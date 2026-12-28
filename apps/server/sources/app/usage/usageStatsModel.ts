import { priceUsage } from './modelPricing';

type Report = { key: string; createdAt: Date; sessionId: string | null; data: PrismaJson.UsageReportData };
type Session = { id: string; updatedAt: Date; encryptionMode: string; metadata: string };

function label(value: unknown) {
    return typeof value === 'string' ? value.trim() || undefined : undefined;
}

function sessionInfo(session: Session) {
    if (session.encryptionMode === 'plain') {
        try {
            const meta = JSON.parse(session.metadata);
            return {
                title: label(meta?.title) ?? label(meta?.name) ?? label(meta?.summary?.text) ?? null,
                agent: label(meta?.flavor) ?? label(meta?.sessionModelsV1?.provider),
                model: label(meta?.sessionModelsV1?.currentModelId) ?? label(meta?.model),
                updatedAt: session.updatedAt.getTime(),
            };
        } catch { /* Older sessions can lack valid JSON. */ }
    }
    return { title: null, updatedAt: session.updatedAt.getTime() };
}

function count(n: unknown) {
    return typeof n === 'number' && Number.isSafeInteger(n) && n > 0 ? n : 0;
}

// Older CLI builds omitted the model entirely. Keep the model label honest and
// expose the proxy used for an estimate separately.
const proxies = new Map([
    ['claude', 'claude-sonnet-4-6'], ['codex', 'gpt-5-codex'],
    ['gemini', 'gemini-2.5-pro'], ['agy', 'gemini-2.5-pro'],
]);

function measurement(row: Report, session?: ReturnType<typeof sessionInfo>) {
    const data = row.data;
    const t = data?.tokens ?? {};
    const legacy = /^(claude|codex|opencode|gemini|agy)(?:-session|-app-server|:)/.exec(row.key)?.[1];
    const agent = (label(data?.agent) ?? legacy ?? session?.agent ?? 'unknown').toLowerCase();
    const model = label(data?.model) ?? session?.model ?? 'unknown';
    const pricedAs = model === 'unknown' ? proxies.get(agent) ?? model : model;
    const cacheReadTokens = count(t.cache_read ?? t.cacheRead);
    const cacheWriteTokens = count(t.cache_creation ?? t.cache_write ?? t.cacheWrite);
    const input = count(t.input);
    const output = count(t.output);
    const thought = count(t.thought);
    const total = count(t.total);
    // Codex input includes cached tokens and output includes reasoning. Some
    // ACP adapters also report inclusive counters, with a matching total.
    const inclusive = row.key.startsWith('codex-app-server:') || (total > 0 && total === input + output);
    const inputTokens = inclusive ? Math.max(0, input - cacheReadTokens - cacheWriteTokens) : input;
    const outputTokens = inclusive ? output || thought : output + thought;
    const parts = inputTokens + outputTokens + cacheReadTokens + cacheWriteTokens;
    const tokens = { inputTokens, outputTokens, cacheReadTokens, cacheWriteTokens, totalTokens: total || parts };
    const price = priceUsage(pricedAs, tokens, row.createdAt);
    return {
        agent, model, pricedAs, tokens, ...price,
        estimated: price.estimated || !label(data?.model) || tokens.totalTokens !== parts,
        unpriced: price.unpriced || (!parts && total > 0),
    };
}

function bucket() {
    return {
        apiEquivalentUsd: 0, cacheSavingsUsd: 0, totalTokens: 0, inputTokens: 0,
        outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, turns: 0,
        estimated: false, unpricedTokens: 0,
    };
}

function add(target: ReturnType<typeof bucket>, value: ReturnType<typeof measurement>, first: boolean) {
    target.apiEquivalentUsd += value.apiEquivalentUsd;
    target.cacheSavingsUsd += value.cacheSavingsUsd;
    target.estimated ||= value.estimated;
    if (value.unpriced) target.unpricedTokens += value.tokens.totalTokens;
    if (first) target.turns++;
    for (const key of Object.keys(value.tokens) as Array<keyof typeof value.tokens>) {
        target[key] += value.tokens[key];
    }
}

function getOrCreate<T>(map: Map<string, T>, key: string, create: () => T) {
    let entry = map.get(key);
    if (!entry) {
        entry = create();
        map.set(key, entry);
    }
    return entry;
}

function ranked<T extends { apiEquivalentUsd: number; totalTokens: number }>(map: Map<string, T>) {
    return [...map.values()].sort((a, b) => b.apiEquivalentUsd - a.apiEquivalentUsd || b.totalTokens - a.totalTokens);
}

export function usageStats(reports: Report[], sessions: Session[] = []) {
    const metadata = new Map(sessions.map(s => [s.id, sessionInfo(s)]));
    type Bucket = ReturnType<typeof bucket>;
    const all = bucket();
    const agents = new Map<string, Bucket & { agent: string }>();
    const models = new Map<string, Bucket & { agent: string; model: string; pricedAs: string }>();
    const days = new Map<string, Bucket & { date: string; byAgent: Record<string, number> }>();
    const top = new Map<string, {
        sessionId: string; title: string | null; updatedAt: number; agent: string; model: string;
        apiEquivalentUsd: number; totalTokens: number;
    }>();
    const activityHeatmap = Array.from({ length: 7 }, () =>
        Array.from({ length: 24 }, () => ({ turns: 0, tokens: 0 })));
    const turnsSeen = new Set<string>();
    const modelTurns = new Set<string>();
    // Assign multi-inference turns to the first report's UTC hour.
    for (const row of reports.sort((a, b) => +a.createdAt - +b.createdAt)) {
        const { sessionId, createdAt } = row;
        const info = sessionId ? metadata.get(sessionId) : undefined;
        const value = measurement(row, info);
        const { agent, model, pricedAs, apiEquivalentUsd, tokens } = value;
        const turn = JSON.stringify([sessionId, agent, row.data?.turnId ?? row.key]);
        const first = !turnsSeen.has(turn);
        turnsSeen.add(turn);
        add(all, value, first);
        add(getOrCreate(agents, agent, () => ({ agent, ...bucket() })), value, first);
        const modelTurn = JSON.stringify([turn, model]);
        add(getOrCreate(models, JSON.stringify([agent, model]), () => ({
            agent, model, pricedAs, ...bucket(),
        })), value, !modelTurns.has(modelTurn));
        modelTurns.add(modelTurn);
        const date = createdAt.toISOString().slice(0, 10);
        const day = getOrCreate(days, date, () => ({ date, byAgent: Object.create(null), ...bucket() }));
        add(day, value, first);
        day.byAgent[agent] = (day.byAgent[agent] ?? 0) + apiEquivalentUsd;
        const cell = activityHeatmap[createdAt.getUTCDay()][createdAt.getUTCHours()];
        if (first) cell.turns++;
        cell.tokens += tokens.totalTokens;
        if (sessionId) {
            const entry = getOrCreate(top, sessionId, () => ({
                sessionId, title: info?.title ?? null, updatedAt: info?.updatedAt ?? +createdAt,
                agent, model, apiEquivalentUsd: 0, totalTokens: 0,
            }));
            if (entry.agent !== agent) entry.agent = 'mixed';
            if (entry.model !== model) entry.model = 'mixed';
            entry.apiEquivalentUsd += apiEquivalentUsd;
            entry.totalTokens += tokens.totalTokens;
        }
    }
    const { turns: turnCount, ...metrics } = all;
    return {
        totals: { ...metrics, turnCount, sessionCount: top.size },
        dailySeries: [...days.values()], byModel: ranked(models), byAgent: ranked(agents),
        topSessions: ranked(top).slice(0, 10), activityHeatmap,
    };
}
