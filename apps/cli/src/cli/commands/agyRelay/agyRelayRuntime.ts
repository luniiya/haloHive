import { spawn } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { watch } from 'node:fs';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { ApiClient } from '@/api/api';
import { createSessionMetadata } from '@/agent/runtime/createSessionMetadata';
import { createBackendRunRuntimeActivityLifecycle } from '@/agent/runtime/initializeBackendRunSession';
import { startSessionHeartbeatLoop } from '@/agent/runtime/session/startSessionHeartbeatLoop';
import type { Metadata, Session } from '@/api/types';
import { configuration } from '@/configuration';
import { readCredentials, readSettings } from '@/persistence';
import { fetchSessionById } from '@/session/transport/http/sessionsHttp';
import { resolveSessionEncryptionContextFromCredentials, tryDecryptSessionMetadata } from '@/session/transport/encryption/sessionEncryptionContext';
import { startAgyVoiceBridge } from './agyVoiceBridge';
import { createAgyRelayController } from './agyRelayController';
import { publishRelayTerminal, resolveRelayTerminal } from './agyRelayTerminal';
import { parseState, startDuplexVoice, tmuxCommands, type RelayState } from './agyRelayModel';

export type AgyRelayOptions = { tmuxTarget: string; conversationId: string; path?: string; title?: string; sessionId?: string; stateFile: string; voice?: { micAddress: string; sink: string } };

async function saveState(file: string, state: RelayState): Promise<void> {
  await mkdir(path.dirname(file), { recursive: true, mode: 0o700 });
  const temporary = `${file}.${randomUUID()}.tmp`;
  await writeFile(temporary, JSON.stringify(state, null, 2) + '\n', { mode: 0o600 });
  await rename(temporary, file);
}
function tmux(argv: string[], input?: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn('tmux', argv, { stdio: ['pipe', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    child.stdout.setEncoding('utf8'); child.stdout.on('data', data => { stdout += data; });
    child.stderr.setEncoding('utf8'); child.stderr.on('data', data => { stderr += data; });
    child.on('error', reject);
    child.on('close', code => code === 0 ? resolve(stdout) : reject(new Error(`tmux ${argv[0]} failed: ${stderr.trim()}`)));
    child.stdin.on('error', () => {}); child.stdin.end(input);
  });
}
export async function runAgyRelay(opts: AgyRelayOptions): Promise<void> {
  let previous: RelayState | null = null;
  try { previous = parseState(JSON.parse(await readFile(opts.stateFile, 'utf8'))); }
  catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
  const directory = opts.path ?? previous?.path ?? process.cwd();
  if (previous && (previous.conversationId !== opts.conversationId || previous.path !== directory || (opts.sessionId && opts.sessionId !== previous.sessionId))) throw new Error('Relay state does not match the requested conversation, path, or session');
  const credentials = await readCredentials();
  if (!credentials) throw new Error('Sign in with hh login first');
  const settings = await readSettings();
  const api = await ApiClient.create(credentials);
  if (!settings.machineId) throw new Error('No machine ID found; run hh setup first');
  const terminal = await resolveRelayTerminal(opts.tmuxTarget, tmux).catch(() => null);
  if (!terminal) console.error(`agy relay: hh attach is unavailable, cannot address tmux target ${opts.tmuxTarget}`);
  const metadata: Metadata = { ...createSessionMetadata({ flavor: 'agy', machineId: settings.machineId, directory, startedBy: 'terminal' }).metadata, ...(opts.title ? { name: opts.title } : {}), agyRelay: { tmuxTarget: opts.tmuxTarget, conversationId: opts.conversationId, path: directory, voiceEnabled: !!opts.voice }, terminal: terminal ?? undefined };
  const requestedId = opts.sessionId ?? previous?.sessionId;
  let base: Session;
  let dataEncryptionKeyBase64: string | undefined;
  if (requestedId) {
    const raw = await fetchSessionById({ token: credentials.token, sessionId: requestedId });
    if (!raw) throw new Error(`Session ${requestedId} was not found`);
    const existing = tryDecryptSessionMetadata({ credentials, rawSession: raw });
    if (!existing) throw new Error('Cannot read session metadata');
    dataEncryptionKeyBase64 = typeof raw.dataEncryptionKey === 'string' ? raw.dataEncryptionKey : undefined;
    const shared = { id: raw.id, seq: raw.seq, initialTranscriptAfterSeq: raw.seq, metadata: existing as Metadata, metadataVersion: raw.metadataVersion, agentState: null, agentStateVersion: raw.agentStateVersion };
    if (raw.encryptionMode === 'plain') base = { ...shared, encryptionMode: 'plain' };
    else {
      const encryption = resolveSessionEncryptionContextFromCredentials(credentials, raw);
      if (!encryption.encryptionKey) throw new Error('Session encryption key unavailable');
      base = { ...shared, encryptionMode: 'e2ee', encryptionKey: encryption.encryptionKey, encryptionVariant: encryption.encryptionVariant };
    }
  } else {
    const tag = createHash('sha256').update(`${os.hostname()}\0${opts.conversationId}\0${directory}`).digest('hex');
    const created = await api.getOrCreateSession({ tag: `agy-relay-${tag}`, metadata, state: { controlledByUser: false } });
    if (!created) throw new Error('Failed to create relay session');
    base = created;
    const raw = await fetchSessionById({ token: credentials.token, sessionId: base.id });
    if (!raw) throw new Error('Created session cannot be fetched');
    dataEncryptionKeyBase64 = typeof raw.dataEncryptionKey === 'string' ? raw.dataEncryptionKey : undefined;
  }
  const state: RelayState = { sessionId: base.id, encryptionMode: base.encryptionMode, ...(dataEncryptionKeyBase64 ? { dataEncryptionKeyBase64 } : {}), lastStepIndex: previous?.lastStepIndex ?? -1, ...(previous?.injectedHashes ? { injectedHashes: previous.injectedHashes } : {}), tmuxTarget: opts.tmuxTarget, conversationId: opts.conversationId, path: directory };
  await saveState(opts.stateFile, state);
  const runtimeActivity = await createBackendRunRuntimeActivityLifecycle(undefined);
  const session = api.sessionSyncClient(base, runtimeActivity.clientConfig());
  let thinking = false;
  let timer: ReturnType<typeof setInterval> | undefined;
  let watcher: ReturnType<typeof watch> | undefined;
  let closeVoice: (() => Promise<void>) | undefined;
  let retireTerminal: (() => Promise<void>) | undefined;
  const pendingAbort = new AbortController();
  let pendingLoop: Promise<void> | undefined;
  try {
    await runtimeActivity.attachSession(session);
    await session.updateMetadata(current => ({ ...current, ...metadata }));
    if (terminal) {
      retireTerminal = await publishRelayTerminal({ happyHomeDir: configuration.happyHomeDir, sessionId: base.id, terminal })
        .catch(error => { console.error('agy relay: could not save hh attach info:', error); return undefined; });
    }
    const observe = session.bindProviderInputOutcomeProducer({ providerId: 'agy', mode: 'tmux-relay', matchesCurrentSession: ({ metadata: current }) => current?.flavor === 'agy' });
    const transcriptPath = path.join(os.homedir(), '.gemini', 'antigravity-cli', 'brain', opts.conversationId, '.system_generated', 'logs', 'transcript.jsonl');
    let stateWrites = Promise.resolve();
    const persist = (current: RelayState) => {
      const snapshot = structuredClone(current);
      const write = stateWrites.then(() => saveState(opts.stateFile, snapshot));
      stateWrites = write.catch(() => {});
      return write;
    };
    const controller = createAgyRelayController({
      transcriptPath, state, saveState: persist,
      sendUser: (text, localId) => session.sendUserTextMessageCommitted(text, { localId, meta: { source: 'cli', sentFrom: 'cli' } }),
      sendTool: (call, meta) => session.sendAgentMessageCommitted('agy', call, { localId: call.callId, meta }),
      sendUsage: usage => session.sendAgentMessage('agy', usage),
      sendAssistant: (text, localId) => session.sendAgentMessageCommitted('agy', { type: 'message', message: text }, { localId }),
      setThinking: value => { thinking = value; session.keepAlive(value, 'remote'); },
      inject: async text => {
        const commands = tmuxCommands(opts.tmuxTarget, `hh-agy-${randomUUID()}`);
        for (let i = 0; i < commands.length; i++) await tmux(commands[i], i === 0 ? text : undefined);
      },
    });
    if (opts.voice) closeVoice = await startAgyVoiceBridge({ session, sessionId: base.id, ...opts.voice, startVoice: async () => {
      await startDuplexVoice(opts.tmuxTarget, () => `hh-agy-${randomUUID()}`, tmux);
    }, stopVoice: async () => { await tmux(['send-keys', '-t', opts.tmuxTarget, 'Escape']); } });
    session.onUserMessage(async (message, info) => {
      try {
        await controller.inject(message.content.text);
        if (info?.providerAcceptancePending && message.localId) observe({ kind: 'accepted', localId: message.localId });
      } catch (error) {
        console.error('agy relay injection failed:', error);
        if (info?.providerAcceptancePending && message.localId) observe({ kind: 'effect_may_have_occurred', localId: message.localId });
        throw error;
      }
    });
    const poll = () => { void controller.poll().catch(error => console.error('agy relay transcript error:', error)); };
    try { watcher = watch(path.dirname(transcriptPath), poll); watcher.on('error', () => { watcher?.close(); watcher = undefined; }); } catch { /* polling covers missing directory */ }
    timer = setInterval(poll, 500);
    const heartbeat = startSessionHeartbeatLoop({ getThinking: () => thinking, getMode: () => 'remote', keepAlive: (value, mode) => session.keepAlive(value, mode) });
    pendingLoop = (async () => {
      while (!pendingAbort.signal.aborted) {
        try {
          let drained = false;
          while (!pendingAbort.signal.aborted && await session.popPendingMessage()) {
            drained = true;
          }
          if (!drained) {
            await session.waitForPendingEligibilityUpdate(pendingAbort.signal);
          }
        } catch (error) {
          if (pendingAbort.signal.aborted) break;
          console.error('agy relay pending drain error:', error);
          await new Promise(resolve => setTimeout(resolve, 1000));
        }
      }
    })();
    console.log(`agy relay attached to session ${base.id}`);
    poll();
    try { await new Promise<void>(resolve => { const stop = () => { process.off('SIGINT', stop); process.off('SIGTERM', stop); resolve(); }; process.on('SIGINT', stop); process.on('SIGTERM', stop); }); }
    finally { pendingAbort.abort(); clearInterval(heartbeat); if (timer) clearInterval(timer); watcher?.close(); await pendingLoop?.catch(() => {}); await controller.drain(); }
  } finally { await retireTerminal?.().catch(() => {}); pendingAbort.abort(); if (timer) clearInterval(timer); watcher?.close(); await closeVoice?.(); await runtimeActivity.dispose().catch(() => {}); await session.close(); }
}
