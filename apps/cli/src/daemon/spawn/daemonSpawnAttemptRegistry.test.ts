import { expect, it } from 'vitest';
import { createDaemonSpawnAttemptRegistry } from './daemonSpawnAttemptRegistry';

it('retains pending acceptance across pruning and starts receipt TTL at the first webhook', () => {
  let now = 0;
  const attempts = createDaemonSpawnAttemptRegistry({ ttlMs: 1000, now: () => now });
  attempts.rememberAccepted({ spawnNonce: 'n', result: { type: 'success', sessionIdStatus: 'pending' } });
  now = 5000;
  expect(attempts.resolve('n')).toEqual({ status: 'pending' });
  expect(attempts.replay('n')).toMatchObject({ sessionIdStatus: 'pending' });
  attempts.settle('n', { type: 'success', sessionId: 's' });
  now += 999;
  attempts.settle('n', { type: 'success', sessionId: 'other' });
  expect(attempts.resolve('n')).toEqual({ status: 'success', sessionId: 's' });
  now++;
  expect(attempts.resolve('n')).toEqual({ status: 'not_found' });
});
