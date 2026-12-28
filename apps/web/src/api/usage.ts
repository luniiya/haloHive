import { api } from "./http";

type UsageContent = { t: string; v: unknown };

export type StatsRange = "7d" | "30d" | "90d" | "all";

/** Token counts and what they would cost at public API rates (docs/usage-stats.md). */
export type UsageMetrics = {
    apiEquivalentUsd: number;
    cacheSavingsUsd: number;
    totalTokens: number;
    inputTokens: number;
    outputTokens: number;
    cacheReadTokens: number;
    cacheWriteTokens: number;
    estimated: boolean;
    unpricedTokens: number;
};
export type UsageBucket = UsageMetrics & { turns: number };
/** `date` is a UTC day; `byAgent` holds USD, not tokens. */
export type UsageDay = UsageBucket & { date: string; byAgent: Record<string, number> };
export type UsageModel = UsageBucket & { model: string; agent: string; pricedAs: string };
export type UsageSession = { sessionId: string; title: string | null; agent: string; model: string; apiEquivalentUsd: number; totalTokens: number; updatedAt: number };
export type HeatCell = { turns: number; tokens: number };
export type UsageStats = {
    totals: UsageMetrics & { sessionCount: number; turnCount: number };
    dailySeries: UsageDay[];
    byModel: UsageModel[];
    byAgent: (UsageBucket & { agent: string })[];
    topSessions: UsageSession[];
    /** UTC weekday (Sunday first), then UTC hour. */
    activityHeatmap: HeatCell[][];
};

/** A provider-account usage record (plan limits). `content.v` is the plain snapshot. */
export const usageApi = {
    /** Everything the account used in the range, priced at public API rates. */
    stats: (range: StatsRange) => api<UsageStats>(`/v1/usage/stats?range=${range}`),
    get: (recordId: string) =>
        api<{ content: UsageContent; metadata: { fetchedAt: number; status: string } }>(
            `/v3/connect/provider-account-usage/${encodeURIComponent(recordId)}`,
        ),
    /** Every usage record of the account: one per subscription. */
    list: () =>
        api<{ records: { recordId: string; content: UsageContent; metadata: { fetchedAt: number; staleAfterMs: number; status: string } }[] }>(
            "/v3/connect/provider-account-usage",
        ),
};
