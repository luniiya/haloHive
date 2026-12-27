import { z } from "zod";
import {
    AccountSessionsResponseSchema,
    AuthAccountSchema,
    ChangePasswordRequestSchema,
    PasswordAuthErrorResponseSchema,
    UpdateAccountRequestSchema,
} from "@halohive/protocol";

import { type Fastify } from "../../types";
import { revokeAllAuthSessionsForAccount, revokeAuthSession } from "@/app/auth/authSessions";
import { changeOwnPassword, listOwnAuthSessions, updateOwnAccount } from "@/app/auth/accountManagement";

const errors = {
    400: PasswordAuthErrorResponseSchema,
    404: PasswordAuthErrorResponseSchema,
    409: PasswordAuthErrorResponseSchema,
};

/** Self-service: profile (username, display name), password, signed-in devices. */
export function registerAccountAuthManagementRoutes(app: Fastify): void {
    app.patch(
        "/v1/account",
        { preHandler: app.authenticate, schema: { body: UpdateAccountRequestSchema, response: { 200: AuthAccountSchema, ...errors } } },
        async (request, reply) => {
            const body = request.body as z.infer<typeof UpdateAccountRequestSchema>;
            const result = await updateOwnAccount({ accountId: request.userId, ...body });
            if (!result.ok) return (reply as any).code(result.statusCode).send({ error: result.error });
            return reply.send(result.account);
        },
    );

    app.post(
        "/v1/account/password",
        {
            preHandler: app.authenticate,
            schema: {
                body: ChangePasswordRequestSchema,
                response: { 200: z.object({ ok: z.literal(true), revokedSessionCount: z.number() }), ...errors },
            },
        },
        async (request, reply) => {
            const body = request.body as z.infer<typeof ChangePasswordRequestSchema>;
            const result = await changeOwnPassword({
                accountId: request.userId,
                currentAuthSessionId: request.authSessionId,
                ...body,
            });
            if (!result.ok) return (reply as any).code(result.statusCode).send({ error: result.error });
            return reply.send({ ok: true, revokedSessionCount: result.revokedSessionCount });
        },
    );

    app.get(
        "/v1/account/sessions",
        { preHandler: app.authenticate, schema: { response: { 200: AccountSessionsResponseSchema } } },
        async (request, reply) => {
            const sessions = await listOwnAuthSessions({ accountId: request.userId, currentAuthSessionId: request.authSessionId });
            return reply.send({ sessions });
        },
    );

    app.delete(
        "/v1/account/sessions/:id",
        {
            preHandler: app.authenticate,
            schema: {
                params: z.object({ id: z.string().min(1).max(64) }),
                response: { 200: z.object({ ok: z.literal(true) }), 404: z.object({ error: z.literal("not-found") }) },
            },
        },
        async (request, reply) => {
            const { id } = request.params as { id: string };
            const revoked = await revokeAuthSession({ authSessionId: id, accountId: request.userId });
            if (!revoked) return reply.code(404).send({ error: "not-found" });
            return reply.send({ ok: true });
        },
    );

    /** "Sign out everywhere else". */
    app.delete(
        "/v1/account/sessions",
        {
            preHandler: app.authenticate,
            schema: { response: { 200: z.object({ ok: z.literal(true), revokedSessionCount: z.number() }) } },
        },
        async (request, reply) => {
            const ids = await revokeAllAuthSessionsForAccount({
                accountId: request.userId,
                exceptAuthSessionId: request.authSessionId ?? null,
            });
            return reply.send({ ok: true, revokedSessionCount: ids.length });
        },
    );
}
