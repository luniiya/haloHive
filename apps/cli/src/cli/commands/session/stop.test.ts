import { afterEach, expect, it, vi } from 'vitest';
import { cmdSessionStop } from './stop';
import { cmdSessionWait } from './wait';

const execute = vi.hoisted(() => vi.fn());
vi.mock('@/session/actions/createCliActionExecutorFromCredentials', () => ({
  createCliActionExecutorFromCredentials: () => ({ execute }),
}));
const deps = { readCredentialsFn: async () => ({ token: '', encryption: null }) };

afterEach(() => { vi.restoreAllMocks(); });

it('does not announce idle without confirmation', async () => {
  const log = vi.spyOn(console, 'log').mockImplementation(() => {});
  execute.mockResolvedValueOnce({ ok: true, result: { sessionId: 's', idle: false, observedAt: 1 } });
  await expect(cmdSessionWait(['wait', 's'], deps)).rejects.toThrow();
  expect(log).not.toHaveBeenCalled();
});

it('does not treat a string stop flag as confirmation', async () => {
  const log = vi.spyOn(console, 'log').mockImplementation(() => {});
  execute.mockResolvedValueOnce({ ok: true, result: { sessionId: 's', stopped: 'false' } });
  await expect(cmdSessionStop(['stop', 's'], deps)).rejects.toThrow();
  expect(log).not.toHaveBeenCalled();
});
