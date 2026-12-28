import { expect, it, vi } from 'vitest';
import type { PtyProcess } from '@/integrations/pty/ptyProvider';
import { createTerminalPtySessionManager } from './terminalPtySessionManager';

it('keeps quiet live attachments at capacity, then reclaims an exited PTY', () => {
  let now = 0;
  let exit!: () => void;
  const kill = vi.fn();
  const write = vi.fn();
  const spawn = vi.fn((): PtyProcess => ({
    kill, write, resize: vi.fn(), onData: () => ({ dispose: vi.fn() }),
    onExit(listener) {
      exit = () => listener({ exitCode: 0 });
      return { dispose: vi.fn() };
    },
  }));
  const manager = createTerminalPtySessionManager({
    ptyProvider: { spawn }, now: () => now,
    config: {
      maxSessions: 1, idleTimeoutMs: 1000, bufferMaxBytes: 4096, bufferMaxEvents: 32,
      urlParseBufferLimit: 1024, maxWriteChunkBytes: 256, defaultCols: 80, defaultRows: 24,
    },
  });
  const attach = { terminalKey: 'session-attach:s', cwd: '/', launch: { file: 'hh', args: ['attach', 's'] } };
  const first = manager.ensure(attach);
  if (!first.ok) throw new Error(first.error);
  const other = { terminalKey: 'shell', cwd: '/' };
  expect(manager.ensure(other)).toMatchObject({ ok: false, errorCode: 'terminal_busy' });
  now = 5000;
  expect(manager.ensure(attach)).toEqual({ ...first, reused: true });
  expect(manager.input({ terminalId: first.terminalId, data: 'x' })).toEqual({ ok: true });
  expect(write).toHaveBeenCalledWith('x');
  write.mockImplementationOnce(() => { throw new Error('closed'); });
  expect(manager.input({ terminalId: first.terminalId, data: 'y' })).toMatchObject({ ok: false });
  expect(write).toHaveBeenCalledTimes(2);
  expect(kill).not.toHaveBeenCalled();
  expect(spawn).toHaveBeenCalledTimes(1);
  exit();
  expect(manager.ensure(other)).toMatchObject({ ok: true, reused: false });
});
