import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Credentials } from '@/persistence';
import type { RawSessionRecord } from '@/session/transport/http/sessionsHttp';
import { evaluateCliSessionAttachEligibility } from '@/session/attach/evaluateCliSessionAttachEligibility';
import { handleAttachCommand } from '@/cli/commands/attach';
import { executeTerminalHostDisposition } from '@/terminal/attachment/terminalHostDisposition';
import { readTerminalAttachmentInfo } from '@/terminal/attachment/terminalAttachmentInfo';
import { parseRelayTerminal, publishRelayTerminal, resolveRelayTerminal } from './agyRelayTerminal';

const terminal = { mode: 'tmux' as const, tmux: { target: 'work:0.0', tmpDir: '/tmp' } };
const credentials = { token: 'token', encryption: null } as unknown as Credentials;
const rawSession = {
  id: 's1', active: true, encryptionMode: 'plain',
  metadata: JSON.stringify({ flavor: 'agy', path: '/work', host: 'box', machineId: 'm1', startedBy: 'terminal' }),
} as unknown as RawSessionRecord;

let home = '';
beforeEach(async () => { home = await mkdtemp(join(tmpdir(), 'agy-relay-terminal-')); });
afterEach(async () => { await rm(home, { recursive: true, force: true }); });
const read = () => readTerminalAttachmentInfo({ happyHomeDir: home, sessionId: 's1' });

it('reads the pane and tmux server directory from tmux itself', async () => {
  const tmux = vi.fn(async () => '/tmp/tmux-1000/default\twork:0.0\n');
  expect(await resolveRelayTerminal('%5', tmux)).toEqual(terminal);
  expect(tmux).toHaveBeenCalledWith(['display-message', '-p', '-t', '%5', expect.stringContaining('#{socket_path}')]);
});

it('refuses missing panes and tmux servers attach cannot select', () => {
  expect(parseRelayTerminal('')).toBeNull();
  expect(parseRelayTerminal('/tmp/tmux-1000/default\t:.')).toBeNull();
  expect(parseRelayTerminal('/tmp/tmux-1000/other\twork:0.0')).toBeNull();
  expect(parseRelayTerminal('/run/custom.sock\twork:0.0')).toBeNull();
});

it('makes a relayed session attachable from outside tmux', async () => {
  const evaluate = async () => evaluateCliSessionAttachEligibility({
    credentials, rawSession, currentMachineId: 'm1', currentMachineHost: 'box', localAttachmentInfo: await read(), insideTmux: false,
  });
  expect(await evaluate()).toMatchObject({ eligible: false, reasonCode: 'missing_local_attach_state' });
  await publishRelayTerminal({ happyHomeDir: home, sessionId: 's1', terminal });
  expect(await evaluate()).toMatchObject({
    eligible: true, agentId: 'agy', attachStrategy: 'terminal_host', terminal,
    plan: { type: 'tmux', target: '=work:0.0', shouldAttach: true, tmuxCommandEnv: { TMUX_TMPDIR: '/tmp' } },
  });
});

it('hh attach opens the relayed tmux pane without sending it keys', async () => {
  await publishRelayTerminal({ happyHomeDir: home, sessionId: 's1', terminal });
  const runTmuxAttachFn = vi.fn(async () => 0);
  await handleAttachCommand(['s1'], {
    readCredentialsFn: async () => credentials,
    readSettingsFn: async () => ({ machineId: 'm1' }) as never,
    fetchSessionByIdFn: async () => rawSession,
    readTerminalAttachmentInfoFn: read,
    runTmuxAttachFn,
  });
  expect(runTmuxAttachFn).toHaveBeenCalledTimes(1);
  expect(runTmuxAttachFn).toHaveBeenCalledWith({ sessionId: 's1', terminal });
});

it('never lets a session stop close the pane the user started', async () => {
  await publishRelayTerminal({ happyHomeDir: home, sessionId: 's1', terminal });
  const info = await read();
  if (info?.version !== 3) throw new Error('expected a borrowed attachment');
  const dispose = vi.fn();
  expect(await executeTerminalHostDisposition({
    happyHomeDir: home, sessionId: 's1', expectedAttachmentId: info.attachmentId,
    intent: { kind: 'destroy_owned_host', reason: 'explicit_user_stop' }, adapter: { kind: 'tmux', dispose } as never,
  })).toMatchObject({ status: 'parked' });
  expect(dispose).not.toHaveBeenCalled();
});

it('removes its record on shutdown but keeps one a newer relay wrote', async () => {
  const retireOld = await publishRelayTerminal({ happyHomeDir: home, sessionId: 's1', terminal });
  const retireNew = await publishRelayTerminal({ happyHomeDir: home, sessionId: 's1', terminal });
  await retireOld();
  expect(await read()).toMatchObject({ version: 3, terminal });
  await retireNew();
  expect(await read()).toBeNull();
});
