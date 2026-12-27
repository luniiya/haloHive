import { expect, it } from 'vitest';
import { nativeAgyQuota } from './quotaFetcher';
import { buildProviderAccountUsageSnapshotFromConnectedServiceQuotaObservation } from '@/daemon/connectedServices/accountUsage/fromConnectedServiceQuotaObservation';

function quota(buckets: unknown[]) {
  return nativeAgyQuota({ command: { data: { groups: [{ name: 'Gemini', buckets }] } } }, 'local', 12345);
}

it('maps native groups into publishable limits, including exhausted windows', () => {
  const snapshot = quota([
    { id: 'g-weekly', window: 'weekly', remaining_fraction: 0.75, reset_time: '2026-12-27T15:00:00Z' },
    { id: 'g-5h', window: '5h', remaining_fraction: 0 },
  ]);
  const usage = buildProviderAccountUsageSnapshotFromConnectedServiceQuotaObservation({ snapshot });
  expect(usage.providerId).toBe('antigravity');
  expect(usage.meters).toMatchObject([
    { remainingPct: 75, resetAtMs: Date.parse('2026-12-27T15:00:00Z'), windowDurationMs: 604800000 },
    { remainingPct: 0, isExhausted: true, windowDurationMs: 18000000 },
  ]);
});

it('rejects empty or incomplete responses to preserve the last good reading', () => {
  expect(() => quota([])).toThrow();
  expect(() => quota([{ id: 'g' }])).toThrow();
  expect(() => quota([{ id: 'g', remaining_fraction: 2 }])).toThrow();
});
