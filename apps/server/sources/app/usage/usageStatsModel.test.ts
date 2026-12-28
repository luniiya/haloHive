import { expect, it } from 'vitest';
import { usageStats } from './usageStatsModel';

const createdAt = new Date('2026-12-27T23:59:59Z');
const row = {
    createdAt, key: 'claude-session', sessionId: 's',
    data: { tokens: { input: 100, output: 20, cache_read: 50, cache_creation: 10, total: 180 }, cost: { total: 999 } },
};
const session = { id: 's', updatedAt: createdAt, encryptionMode: 'plain', metadata: JSON.stringify({
    summary: { text: 'Example' }, sessionModelsV1: { currentModelId: 'claude-opus-5-6' },
}) };

it('reconstructs legacy usage from plain metadata without trusting provider cost', () => {
    const stats = usageStats([row], [session]);
    expect(stats.totals).toMatchObject({
        apiEquivalentUsd: .00086, cacheSavingsUsd: .00018, totalTokens: 180, turnCount: 1,
        sessionCount: 1, estimated: true, cacheReadTokens: 50, cacheWriteTokens: 10,
    });
    expect(stats.topSessions[0]).toMatchObject({ agent: 'claude', title: 'Example', updatedAt: +createdAt });
    expect(stats.dailySeries[0].byAgent.claude).toBe(.00086);
});

it('uses a disclosed proxy and never reads encrypted titles', () => {
    const stats = usageStats([row], [{ ...session, encryptionMode: 'e2ee' }]);
    expect(stats.byModel[0]).toMatchObject({ model: 'unknown', pricedAs: 'claude-sonnet-4-6', estimated: true });
    expect(stats.topSessions[0].title).toBeNull();
});

it('groups in UTC and counts multiple inferences in one turn once', () => {
    const first = { ...row, data: { ...row.data, turnId: 'a', model: 'gpt-5', agent: 'opencode' } };
    const next = { ...first, key: 'b', createdAt: new Date('2026-12-28T00:00Z') };
    const stats = usageStats([next, first]);
    expect(stats.dailySeries.map(day => day.date)).toEqual(['2026-12-27', '2026-12-28']);
    expect(stats.activityHeatmap[0][23]).toEqual({ turns: 1, tokens: 180 });
    expect(stats.activityHeatmap[1][0]).toEqual({ turns: 0, tokens: 180 });
    expect(stats.byAgent[0]).toMatchObject({ agent: 'opencode', turns: 1, totalTokens: 360 });
});

it('does not double charge cached input or reasoning for legacy Codex', () => {
    const data = { model: 'gpt-5', tokens: { input: 100, cache_read: 60, output: 10, thought: 4, total: 110 }, cost: { total: 0 } };
    expect(usageStats([{ ...row, key: 'codex-app-server:x', data }]).totals).toMatchObject({
        inputTokens: 40, outputTokens: 10, apiEquivalentUsd: .0001575, estimated: false,
    });
});

it('keeps unpriced account usage and ranks only the ten highest spend sessions', () => {
    const rows = Array.from({ length: 12 }, (_, i) => ({
        ...row, sessionId: String(i), data: { ...row.data, tokens: { input: i, total: i } },
    }));
    const stats = usageStats([...rows, { ...row, sessionId: null, key: 'other' }]);
    expect(stats.totals).toMatchObject({ sessionCount: 12, turnCount: 13, unpricedTokens: 180 });
    expect(stats.topSessions).toHaveLength(10);
    expect(stats.topSessions.map(s => s.sessionId)).toEqual(rows.slice(2).reverse().map(s => s.sessionId));
});

it('returns a rectangular empty heatmap and no buckets', () => {
    const stats = usageStats([]);
    expect(stats.activityHeatmap).toEqual(Array(7).fill(Array(24).fill({ tokens: 0, turns: 0 })));
    expect(stats.totals).toMatchObject({ sessionCount: 0, turnCount: 0, totalTokens: 0, apiEquivalentUsd: 0 });
    expect(stats.dailySeries).toEqual([]);
});

it('reprices historical imports with stale flags or zero cost', () => {
    const data = { ...row.data, model: 'gpt-6-sol', unpriced: true };
    const stats = usageStats([{ ...row, data }, {
        ...row, data: { ...row.data, model: 'gpt-6.2-astra', cost: { total: 0 } },
    }]);
    expect(stats.byModel.map(m => m.apiEquivalentUsd)).toEqual([.00172, .00043]);
    expect(stats.totals.unpricedTokens).toBe(0);
});

it('can price total-only reports only when usage is free', () => {
    const reports = ['gpt-6-sol', 'deepseek-v4.1-flash-free'].map(model => ({
        ...row, data: { model, tokens: { total: 100 }, cost: { total: 0 } },
    }));
    expect(usageStats(reports).totals).toMatchObject({ totalTokens: 200, unpricedTokens: 100, apiEquivalentUsd: 0 });
});
