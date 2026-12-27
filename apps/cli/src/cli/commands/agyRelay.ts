import os from 'node:os';
import path from 'node:path';
import type { CommandContext } from '@/cli/commandRegistry';
import { parseLoopbackAddress, isValidVoiceSink } from './agyRelay/agyVoiceModel';
import { runAgyRelay } from './agyRelay/agyRelayRuntime';

const usage = 'hh agy-relay --tmux <target> --conversation <conv-id> [--path <dir>] [--title <title>] [--session-id <hh-session-id>] [--state-file <path>] [--voice] [--voice-mic-addr <host:port>] [--voice-sink <sink-name>]';
export async function handleAgyRelayCommand(context: CommandContext): Promise<void> {
  const args = context.args.slice(1);
  if (args.includes('--help') || args.includes('-h')) { console.log(usage); return; }
  const voice = args.includes('--voice');
  const flags: Record<string, string> = {};
  const allowed = new Set(['--tmux', '--conversation', '--path', '--title', '--session-id', '--state-file', '--voice-mic-addr', '--voice-sink']);
  for (let i = 0; i < args.length; i++) {
    const key = args[i];
    if (key === '--voice') continue;
    if (!allowed.has(key) || !args[i + 1] || args[i + 1].startsWith('--') || flags[key]) throw new Error(`Invalid argument: ${key}\n${usage}`);
    flags[key] = args[++i];
  }
  const conversationId = flags['--conversation'];
  if (!flags['--tmux'] || !conversationId || !/^[a-zA-Z0-9_-]+$/.test(conversationId)) throw new Error(usage);
  const voiceEnabled = voice || !!flags['--voice-mic-addr'] || !!flags['--voice-sink'];
  const micAddress = flags['--voice-mic-addr'] ?? '127.0.0.1:4713';
  const sink = flags['--voice-sink'] ?? 'neon_voice';
  if (voiceEnabled) { parseLoopbackAddress(micAddress); if (!isValidVoiceSink(sink)) throw new Error('Invalid voice sink name'); }
  await runAgyRelay({ ...(voiceEnabled ? { voice: { micAddress, sink } } : {}), tmuxTarget: flags['--tmux'], conversationId, ...(flags['--path'] ? { path: path.resolve(flags['--path']) } : {}), ...(flags['--title'] ? { title: flags['--title'] } : {}), ...(flags['--session-id'] ? { sessionId: flags['--session-id'] } : {}), stateFile: path.resolve(flags['--state-file'] ?? path.join(os.homedir(), '.halohive', 'agy-relay', `${conversationId}.json`)) });
}
