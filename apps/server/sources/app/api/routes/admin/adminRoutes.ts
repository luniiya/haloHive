import { z } from "zod";
import {
    AdminCreateUserRequestSchema,
    AdminResetPasswordRequestSchema,
    AdminServerInfoSchema,
    AdminSessionsResponseSchema,
    AdminSettingsSchema,
    AdminUpdateSettingsRequestSchema,
    AdminUpdateUserRequestSchema,
    AdminUserDetailResponseSchema,
    AdminUserSchema,
    AdminUsersResponseSchema,
    PasswordAuthErrorResponseSchema,
} from "@halohive/protocol";

import packageJson from "../../../../../package.json";
import { type Fastify } from "../../types";
import { revokeAuthSession } from "@/app/auth/authSessions";
import {
    adminCreateUser,
    adminDeleteUser,
    adminGetSettings,
    adminGetUser,
    adminListSessions,
    adminListUsers,
    adminResetPassword,
    adminServerInfo,
    adminUpdateSettings,
    adminUpdateUser,
    readAdminFlags,
} from "@/app/auth/accountManagement";

/** preHandler after app.authenticate: admin flag is read from the DB on every call, never from the token. */
export async function requireAdmin(request: any, reply: any): Promise<void> {
    const flags = await readAdminFlags(request.userId);
    if (!flags || flags.disabled || !flags.isAdmin) {
        return reply.code(403).send({ error: "forbidden" });
    }
}

const idParams = z.object({ id: z.string().min(1).max(64) });
const errors = {
    400: PasswordAuthErrorResponseSchema,
    404: PasswordAuthErrorResponseSchema,
    409: PasswordAuthErrorResponseSchema,
};

function sendFailure(reply: any, result: { statusCode: number; error: string }) {
    return reply.code(result.statusCode).send({ error: result.error });
}

export function adminRoutes(app: Fastify): void {
    const guard = [app.authenticate, requireAdmin];

    app.get("/v1/admin/users", { preHandler: guard, schema: { response: { 200: AdminUsersResponseSchema } } }, async (_request, reply) => {
        return reply.send({ users: await adminListUsers() });
    });

    app.post(
        "/v1/admin/users",
        { preHandler: guard, schema: { body: AdminCreateUserRequestSchema, response: { 201: AdminUserSchema, ...errors } } },
        async (request, reply) => {
            const body = request.body as z.infer<typeof AdminCreateUserRequestSchema>;
            const result = await adminCreateUser(body);
            if (!result.ok) return sendFailure(reply, result);
            return reply.code(201).send(result.user);
        },
    );

    app.get(
        "/v1/admin/users/:id",
        { preHandler: guard, schema: { params: idParams, response: { 200: AdminUserDetailResponseSchema, 404: PasswordAuthErrorResponseSchema } } },
        async (request, reply) => {
            const { id } = request.params as { id: string };
            const detail = await adminGetUser(id);
            if (!detail) return reply.code(404).send({ error: "not-found" });
            return reply.send(detail);
        },
    );

    app.patch(
        "/v1/admin/users/:id",
        { preHandler: guard, schema: { params: idParams, body: AdminUpdateUserRequestSchema, response: { 200: AdminUserSchema, ...errors } } },
        async (request, reply) => {
            const { id } = request.params as { id: string };
            const body = request.body as z.infer<typeof AdminUpdateUserRequestSchema>;
            const result = await adminUpdateUser({ actorId: request.userId, accountId: id, ...body });
            if (!result.ok) return sendFailure(reply, result);
            return reply.send(result.user);
        },
    );

    app.post(
        "/v1/admin/users/:id/password",
        {
            preHandler: guard,
            schema: {
                params: idParams,
                body: AdminResetPasswordRequestSchema,
                response: { 200: z.object({ ok: z.literal(true), revokedSessionCount: z.number() }), ...errors },
            },
        },
        async (request, reply) => {
            const { id } = request.params as { id: string };
            const body = request.body as z.infer<typeof AdminResetPasswordRequestSchema>;
            const result = await adminResetPassword({ accountId: id, password: body.password });
            if (!result.ok) return sendFailure(reply, result);
            return reply.send({ ok: true, revokedSessionCount: result.revokedSessionCount });
        },
    );

    app.delete(
        "/v1/admin/users/:id",
        { preHandler: guard, schema: { params: idParams, response: { 200: z.object({ ok: z.literal(true) }), ...errors } } },
        async (request, reply) => {
            const { id } = request.params as { id: string };
            const result = await adminDeleteUser({ actorId: request.userId, accountId: id });
            if (!result.ok) return sendFailure(reply, result);
            return reply.send({ ok: true });
        },
    );

    app.get(
        "/v1/admin/sessions",
        {
            preHandler: guard,
            schema: { querystring: z.object({ accountId: z.string().max(64).optional() }), response: { 200: AdminSessionsResponseSchema } },
        },
        async (request, reply) => {
            const { accountId } = request.query as { accountId?: string };
            return reply.send({ sessions: await adminListSessions({ accountId, currentAuthSessionId: request.authSessionId }) });
        },
    );

    app.delete(
        "/v1/admin/sessions/:id",
        {
            preHandler: guard,
            schema: { params: idParams, response: { 200: z.object({ ok: z.literal(true) }), 404: z.object({ error: z.literal("not-found") }) } },
        },
        async (request, reply) => {
            const { id } = request.params as { id: string };
            if (!(await revokeAuthSession({ authSessionId: id }))) return reply.code(404).send({ error: "not-found" });
            return reply.send({ ok: true });
        },
    );

    app.get("/v1/admin/settings", { preHandler: guard, schema: { response: { 200: AdminSettingsSchema } } }, async (_request, reply) => {
        return reply.send(await adminGetSettings());
    });

    app.patch(
        "/v1/admin/settings",
        { preHandler: guard, schema: { body: AdminUpdateSettingsRequestSchema, response: { 200: AdminSettingsSchema } } },
        async (request, reply) => {
            return reply.send(await adminUpdateSettings(request.body as z.infer<typeof AdminUpdateSettingsRequestSchema>));
        },
    );

    app.get("/v1/admin/server", { preHandler: guard, schema: { response: { 200: AdminServerInfoSchema } } }, async (_request, reply) => {
        return reply.send(await adminServerInfo({ version: packageJson.version }));
    });
}
