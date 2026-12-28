import { createHash } from 'node:crypto';
import { priceHistory } from '@halohive/protocol';
import { z } from 'zod';
import { db } from '@/storage/db';

const count = z.number().int().nonnegative().safe();
const row = z.object({
    key: z.string().max(240).regex(/^import:(claude|codex|opencode|agy):\S+$/),
    timestamp: z.union([count.max(8640000000000000), z.string().datetime({ offset: true })]),
    agent: z.enum(['claude', 'codex', 'opencode', 'agy']),
    model: z.string().trim().min(1).max(256),
    sessionTitle: z.string().max(512).optional(),
    tokens: z.object({ input: count, output: count, cacheRead: count, cacheWrite: count, total: count.positive() }),
}).refine(({ agent, key, tokens: t }) => key.startsWith(`import:${agent}:`) &&
    t.total === t.input + t.output + t.cacheRead + t.cacheWrite);

export const importBody = z.object({ rows: z.array(row).min(1).max(500) });

export async function importUsage(accountId: string, rows: z.infer<typeof row>[]) {
    const reports = new Map(rows.map(({ key, timestamp, agent, model, tokens }) => {
        // Nullable sessionId makes the composite unique index insufficient for concurrent imports.
        const id = createHash('sha256').update(JSON.stringify([accountId, key])).digest('hex');
        const createdAt = new Date(timestamp);
        const { apiEquivalentUsd, cacheSavingsUsd } = priceHistory(model, agent, tokens, createdAt);
        const cost = { total: apiEquivalentUsd, apiEquivalentUsd, cacheSavingsUsd };
        return [key, { accountId, sessionId: null, key, id, createdAt, data: { agent, model, tokens, cost } }];
    }));

    // Match session reports from current clients as well as previous imports.
    const liveKeys = new Map<string, string>();
    for (const key of reports.keys()) {
        const live = key.replace(/^import:claude:/, 'claude:')
            .replace(/^import:codex:/, 'codex-app-server:')
            .replace(/^import:opencode:/, 'opencode-session:');
        if (live !== key) liveKeys.set(live, key);
    }
    const liveReports = await db.usageReport.findMany({
        where: { accountId, key: { in: [...liveKeys.keys()] } }, select: { key: true },
    });
    for (const { key } of liveReports) reports.delete(liveKeys.get(key) ?? key);

    // SQLite lacks skipDuplicates. Retry a racing bulk insert after removing the winner's keys.
    while (reports.size) {
        const existing = await db.usageReport.findMany({
            where: { accountId, key: { in: [...reports.keys()] } }, select: { key: true },
        });
        for (const { key } of existing) reports.delete(key);
        if (!reports.size) break;
        try {
            const { count } = await db.usageReport.createMany({ data: [...reports.values()] });
            return { imported: count, skipped: rows.length - count };
        } catch (error) {
            if ((error as { code?: string }).code !== 'P2002') throw error;
            const winner = await db.usageReport.findFirst({
                where: { accountId, key: { in: [...reports.keys()] } }, select: { key: true },
            });
            if (!winner) throw error;
            reports.delete(winner.key);
        }
    }
    return { imported: 0, skipped: rows.length };
}
