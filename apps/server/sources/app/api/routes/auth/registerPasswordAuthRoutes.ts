import { z } from "zod";
import {
    AuthMeResponseSchema,
    AuthTokenResponseSchema,
    PasswordAuthErrorResponseSchema,
    PasswordCredentialsRequestSchema,
    SetupStatusResponseSchema,
} from "@halohive/protocol";

import { type Fastify } from "../../types";
import { resolveApiHotEndpointRateLimit } from "@/app/api/utils/apiRateLimitCatalog";
import { revokeAuthSession } from "@/app/auth/authSessions";
import {
    getSetupStatus,
    loginWithPassword,
    readAuthAccount,
    registerPasswordAccount,
    setupAdminAccount,
    type PasswordAuthResult,
    type SessionClient,
} from "@/app/auth/passwordAccounts";

function readSessionClient(request: any, body: { client?: { kind?: string; label?: string } }): SessionClient {
    const userAgent = request.headers?.["user-agent"];
    return {
        kind: body.client?.kind ?? "web",
        label: body.client?.label ?? null,
        userAgent: typeof userAgent === "string" ? userAgent : null,
        ip: typeof request.ip === "string" ? request.ip : null,
    };
}

function sendResult(reply: any, result: PasswordAuthResult, successStatus: number) {
    if (!result.ok) return reply.code(result.statusCode).send({ error: result.error });
    return reply.code(successStatus).send({ token: result.token, account: result.account });
}

const errorResponses = {
    400: PasswordAuthErrorResponseSchema,
    401: PasswordAuthErrorResponseSchema,
    403: PasswordAuthErrorResponseSchema,
    409: PasswordAuthErrorResponseSchema,
};

export function registerPasswordAuthRoutes(app: Fastify): void {
    app.get(
        "/v1/auth/setup-status",
        { schema: { response: { 200: SetupStatusResponseSchema } } },
        async (_request, reply) => reply.send(await getSetupStatus()),
    );

    app.post(
        "/v1/auth/setup",
        {
            config: { rateLimit: resolveApiHotEndpointRateLimit(process.env, "auth.setup") },
            schema: {
                body: PasswordCredentialsRequestSchema,
                response: { 201: AuthTokenResponseSchema, ...errorResponses },
            },
        },
        async (request, reply) => {
            const body = request.body as z.infer<typeof PasswordCredentialsRequestSchema>;
            const result = await setupAdminAccount({ ...body, client: readSessionClient(request, body) });
            return sendResult(reply, result, 201);
        },
    );

    app.post(
        "/v1/auth/register",
        {
            config: { rateLimit: resolveApiHotEndpointRateLimit(process.env, "auth.register") },
            schema: {
                body: PasswordCredentialsRequestSchema,
                response: { 201: AuthTokenResponseSchema, ...errorResponses },
            },
        },
        async (request, reply) => {
            const body = request.body as z.infer<typeof PasswordCredentialsRequestSchema>;
            const result = await registerPasswordAccount({ ...body, client: readSessionClient(request, body) });
            return sendResult(reply, result, 201);
        },
    );

    app.post(
        "/v1/auth/login",
        {
            config: { rateLimit: resolveApiHotEndpointRateLimit(process.env, "auth.login") },
            schema: {
                body: PasswordCredentialsRequestSchema,
                response: { 200: AuthTokenResponseSchema, ...errorResponses },
            },
        },
        async (request, reply) => {
            const body = request.body as z.infer<typeof PasswordCredentialsRequestSchema>;
            const result = await loginWithPassword({ ...body, client: readSessionClient(request, body) });
            return sendResult(reply, result, 200);
        },
    );

    app.post(
        "/v1/auth/logout",
        {
            preHandler: app.authenticate,
            schema: { response: { 200: z.object({ ok: z.literal(true) }) } },
        },
        async (request, reply) => {
            if (request.authSessionId) {
                await revokeAuthSession({ authSessionId: request.authSessionId, accountId: request.userId });
            }
            return reply.send({ ok: true });
        },
    );

    app.get(
        "/v1/auth/me",
        {
            preHandler: app.authenticate,
            schema: { response: { 200: AuthMeResponseSchema, 401: z.object({ error: z.string() }) } },
        },
        async (request, reply) => {
            const account = await readAuthAccount(request.userId);
            if (!account) return reply.code(401).send({ error: "account-not-found" });
            return reply.send({ ...account, authSessionId: request.authSessionId ?? "" });
        },
    );
}
