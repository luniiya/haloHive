import { expect, it } from 'vitest';
import type { RawSessionListRow } from '@/session/transport/http/sessionsHttp';
import { summarizeSessionRow } from './sessionSummary';

it.each([
  [true, 'idle', 0, 'idle'],
  [true, 'active', 1, 'active'],
  [true, 'idle', 1, undefined],
  [false, 'active', 1, undefined],
] as const)('reports presence %s separately from activity %s with count %i', (active, state, count, expected) => {
  const row = {
    id: 's', encryptionMode: 'plain', metadata: '{}', active, activeAt: 1, createdAt: 1, updatedAt: 1,
    runtimeActivityState: state, runtimeActivityActiveCount: count, runtimeActivityObservedAt: 1, runtimeActivityRevision: 1,
  } as RawSessionListRow;
  const summary = summarizeSessionRow({ credentials: { token: '', encryption: null }, row });
  expect(summary.active).toBe(active);
  expect(summary.runtimeActivityState).toBe(expected);
  expect(summary.runtimeActivityActiveCount).toBe(expected ? count : undefined);
});
