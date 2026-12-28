import Fastify, { type FastifyRequest, type FastifyReply } from 'fastify';
import { serializerCompiler, validatorCompiler, type ZodTypeProvider } from 'fastify-type-provider-zod';
import { expect, it, vi } from 'vitest';
import { registerAccountUsageRoutes } from './registerAccountUsageRoutes';

const mocks = vi.hoisted(() => ({ reports: vi.fn(), insert: vi.fn(), winner: vi.fn(), sessions: vi.fn(), write: vi.fn() }));
vi.mock('@/storage/db', () => ({ db: {
    usageReport: { createMany: mocks.insert, findFirst: mocks.winner, findMany: mocks.reports }, session: { findMany: mocks.sessions },
} }));
vi.mock('@/app/events/eventRouter', () => ({}));
vi.mock('@/app/usage/usageReportWriteService', () => ({ recordUsageReportForAccount: mocks.write }));

function makeApp() {
    const app = Fastify().withTypeProvider<ZodTypeProvider>();
    app.setValidatorCompiler(validatorCompiler);
    app.setSerializerCompiler(serializerCompiler);
    app.decorate('authenticate', async (request: FastifyRequest, reply: FastifyReply) => {
        if (!request.headers.authorization) return reply.code(401).send();
        request.userId = 'account';
    });
    registerAccountUsageRoutes(app);
    return app;
}

it('authenticates, validates ranges, scopes both reads and prices existing reports', async () => {
    const app = makeApp();
    const url = '/v1/usage/stats';
    const headers = { authorization: 'test' };
    try {
        expect((await app.inject({ url })).statusCode).toBe(401);
        expect((await app.inject({ url: url + '?range=1d', headers })).statusCode).toBe(400);
        expect(mocks.reports).not.toHaveBeenCalled();
        mocks.reports.mockResolvedValue([{ sessionId: 's', key: 'claude-session', createdAt: new Date(),
            data: { tokens: { input: 10, total: 10 }, cost: { total: 0 } } }]);
        mocks.sessions.mockResolvedValue([]);
        for (const range of ['7d', '30d', '90d', 'all', '']) {
            const response = await app.inject({ url: range ? url + '?range=' + range : url, headers });
            expect(response.statusCode).toBe(200);
            expect(response.json().totals.apiEquivalentUsd).toBe(.00003);
            const { where } = mocks.reports.mock.lastCall![0];
            expect(where.accountId).toBe('account');
            const start = new Date(where.createdAt.lte);
            start.setUTCHours(0, 0, 0, 0);
            start.setUTCDate(start.getUTCDate() + 1 - parseInt(range || '30d', 10));
            expect(where.createdAt.gte).toEqual(range === 'all' ? undefined : start);
            expect(mocks.sessions.mock.lastCall![0].where).toEqual({ accountId: 'account', id: { in: ['s'] } });
        }
        mocks.write.mockResolvedValue({ ok: true, changed: false, report: { id: 'r', createdAt: new Date(), updatedAt: new Date() } });
        const payload = { sessionId: 's', key: 'k', model: 'gpt-5', agent: 'codex', turnId: 'a', tokens: { total: 2 }, cost: { total: 0 } };
        expect((await app.inject({ method: 'POST', url: '/v2/usage-reports', headers, payload })).statusCode).toBe(200);
        expect(mocks.write).toHaveBeenCalledWith({ ...payload, userId: 'account' });
    } finally {
        await app.close();
    }
});

it('imports authenticated historical rows once and prices them in the original UTC hour', async () => {
    const app = makeApp();
    const row = { agent: 'claude', key: 'import:claude:example', timestamp: '2020-01-02T01:30:00+02:00',
        model: 'claude-sonnet-4-6', tokens: { input: 1, output: 1, cacheRead: 10, cacheWrite: 0, total: 12 } };
    const post = (rows: unknown[], auth = true) => app.inject({
        method: 'POST', url: '/v1/usage/import', payload: { rows },
        headers: auth ? { authorization: 'test' } : {},
    });
    try {
        expect((await post([row], false)).statusCode).toBe(401);
        for (const invalid of [[], Array(501).fill(row), [{ ...row, timestamp: 'invalid' }],
            [{ ...row, tokens: { ...row.tokens, input: -1 } }], [{ ...row, key: 'live' }]]) {
            expect((await post(invalid)).statusCode).toBe(400);
        }
        mocks.reports.mockResolvedValue([]);
        mocks.insert.mockResolvedValue({ count: 1 });
        expect((await post([row, row])).json()).toEqual({ imported: 1, skipped: 1 });
        const { data } = mocks.insert.mock.lastCall![0];
        expect(data).toHaveLength(1);
        expect(data[0]).toMatchObject({ accountId: 'account', sessionId: null,
            createdAt: new Date('2020-01-01T23:30:00Z'), data: { cost: {
                apiEquivalentUsd: .000021, cacheSavingsUsd: .000027,
            } } });
        mocks.reports.mockResolvedValue(data);
        expect((await post([row])).json()).toEqual({ imported: 0, skipped: 1 });
        expect(mocks.insert).toHaveBeenCalledTimes(1);
        mocks.reports.mockResolvedValueOnce([{ key: "claude:example" }]);
        expect((await post([row])).json()).toEqual({ imported: 0, skipped: 1 });
        mocks.reports.mockResolvedValueOnce([]).mockResolvedValueOnce([]);
        mocks.insert.mockRejectedValueOnce({ code: "P2002" });
        mocks.winner.mockResolvedValue({ key: row.key });
        expect((await post([row])).json()).toEqual({ imported: 0, skipped: 1 });
        expect(mocks.insert.mock.lastCall![0].data[0].id).toBe(data[0].id);
        const stats = (await app.inject({ url: '/v1/usage/stats?range=all', headers: { authorization: 'test' } })).json();
        expect(stats.dailySeries[0].date).toBe('2020-01-01');
        expect(stats.activityHeatmap[3][23].tokens).toBe(12);
    } finally { await app.close(); }
});
