import Fastify, { type FastifyRequest, type FastifyReply } from 'fastify';
import { serializerCompiler, validatorCompiler, type ZodTypeProvider } from 'fastify-type-provider-zod';
import { expect, it, vi } from 'vitest';
import { registerAccountUsageRoutes } from './registerAccountUsageRoutes';

const mocks = vi.hoisted(() => ({ reports: vi.fn(), sessions: vi.fn(), write: vi.fn() }));
vi.mock('@/storage/db', () => ({ db: {
    usageReport: { findMany: mocks.reports }, session: { findMany: mocks.sessions },
} }));
vi.mock('@/app/events/eventRouter', () => ({}));
vi.mock('@/app/usage/usageReportWriteService', () => ({ recordUsageReportForAccount: mocks.write }));

it('authenticates, validates ranges, scopes both reads and prices existing reports', async () => {
    const app = Fastify().withTypeProvider<ZodTypeProvider>();
    app.setValidatorCompiler(validatorCompiler);
    app.setSerializerCompiler(serializerCompiler);
    app.decorate('authenticate', async (request: FastifyRequest, reply: FastifyReply) => {
        if (!request.headers.authorization) return reply.code(401).send();
        request.userId = 'account';
    });
    registerAccountUsageRoutes(app);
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
