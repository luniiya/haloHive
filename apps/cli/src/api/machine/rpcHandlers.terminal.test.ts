import { expect, it, vi } from 'vitest';
import { RPC_METHODS } from '@halohive/protocol/rpc';
import type { RpcHandlerManager } from '../rpc/RpcHandlerManager';
import type { TerminalPtySessionManager } from '@/daemon/terminalPty/terminalPtySessionManager';
import { registerMachineTerminalRpcHandlers } from './rpcHandlers.terminal';

it('reserves attach keys for fixed hh attach launches across ensure and restart', async () => {
  const handlers = new Map<string, (raw: unknown) => Promise<unknown>>();
  const ensure = vi.fn(() => ({ ok: true, terminalId: 't', reused: true }));
  const restart = vi.fn();
  registerMachineTerminalRpcHandlers({
    rpcHandlerManager: { registerHandler: handlers.set.bind(handlers) } as unknown as RpcHandlerManager,
    deps: {
      env: { HALOHIVE_DAEMON_TERMINAL_ENABLED: '1' },
      workingDirectory: process.cwd(), accessPolicy: { kind: 'osUser' },
      sessionManager: { ensure, restart } as unknown as TerminalPtySessionManager,
      buildHappyCliSubprocessLaunchSpecFn: (args) => ({ runtime: 'binary', filePath: 'hh', args, env: {} }),
    },
  });
  const key = { terminalKey: 'session-attach:s' };
  const open = handlers.get(RPC_METHODS.DAEMON_TERMINAL_ENSURE)!;
  const reset = handlers.get(RPC_METHODS.DAEMON_TERMINAL_RESTART)!;
  expect(await open(key)).toMatchObject({ ok: false });
  expect(await reset({ ...key, launch: { kind: 'halohive_cli', args: ['status'] } })).toMatchObject({ ok: false });
  expect(restart).not.toHaveBeenCalled();
  await open({ terminalKey: 'other', launch: { kind: 'session_attach', sessionId: 's' } });
  expect(ensure).toHaveBeenCalledTimes(1);
  expect(ensure).toHaveBeenCalledWith(expect.objectContaining({
    ...key, launch: expect.objectContaining({ file: 'hh', args: ['attach', 's'] }),
  }));
});

it('attaches outside any tmux the daemon runs in', async () => {
  const handlers = new Map<string, (raw: unknown) => Promise<unknown>>();
  const restart = vi.fn(() => ({ ok: true, terminalId: 't', reused: false }));
  registerMachineTerminalRpcHandlers({
    rpcHandlerManager: { registerHandler: handlers.set.bind(handlers) } as unknown as RpcHandlerManager,
    deps: {
      env: { HALOHIVE_DAEMON_TERMINAL_ENABLED: '1', TMUX: '/tmp/tmux-1/default,1,0' },
      workingDirectory: process.cwd(), accessPolicy: { kind: 'osUser' },
      sessionManager: { restart } as unknown as TerminalPtySessionManager,
      buildHappyCliSubprocessLaunchSpecFn: (args) => ({ runtime: 'binary', filePath: 'hh', args, env: { A: '1' } }),
    },
  });
  await handlers.get(RPC_METHODS.DAEMON_TERMINAL_RESTART)!({ launch: { kind: 'session_attach', sessionId: 's' } });
  expect(restart).toHaveBeenCalledWith(expect.objectContaining({
    launch: { file: 'hh', args: ['attach', 's'], env: { A: '1', TMUX: '', TMUX_PANE: '' } },
  }));
});
