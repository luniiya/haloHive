import { expect, it, vi } from 'vitest';
import { fetchChanges } from '../changes';
import { runSessionChangesSyncOnConnect } from './sessionChangesSyncOnConnect';

vi.mock('../changes', () => ({ fetchChanges: vi.fn() }));

it.each([
    ['reconnect', false, true, true, 1, 1],
    ['reconnect', true, true, true, 1, 1],
    ['reconnect', false, false, true, 1, 1],
    ['reconnect', false, true, false, 1, 1],
    ['connect', false, true, true, 0, 0],
    ['connect', true, true, true, 0, 1],
] as const)('syncs %s full=%s transcript=%s snapshot=%s once', async (reason, full, transcript, snapshot, catches, refreshes) => {
    const entry = { entityId: 's', cursor: 1, changedAt: 1, kind: 'session' };
    const changes = full ? Array.from({ length: 200 }, () => ({ ...entry, entityId: 'other' })) : [
        entry, { ...entry, kind: 'share' }, { ...entry, hint: { lastMessageSeq: 8 } },
        { ...entry, hint: { pendingCount: 1, pendingVersion: 2 } },
    ];
    vi.mocked(fetchChanges).mockResolvedValue({ status: 'ok', response: { changes, nextCursor: 200 } });
    const catchUp = vi.fn(async () => { if (!transcript) throw new Error('offline'); });
    const refresh = vi.fn(async () => snapshot);
    const write = vi.fn();
    const pending = vi.fn();
    await runSessionChangesSyncOnConnect({
        reason, token: '', sessionId: 's', lastObservedMessageSeq: 3,
        getAccountId: async () => 'account', readChangesCursor: async () => 0,
        writeChangesCursor: write, catchUpSessionMessages: catchUp,
        syncSessionSnapshotFromServer: refresh, applyPendingQueueState: pending, onDebug: vi.fn(),
    });
    expect(pending).toHaveBeenCalledTimes(full ? 0 : 1);
    expect(catchUp).toHaveBeenCalledTimes(catches);
    expect(refresh).toHaveBeenCalledTimes(refreshes);
    expect(write).toHaveBeenCalledTimes(transcript && snapshot ? 1 : 0);
});
