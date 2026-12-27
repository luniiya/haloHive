import { z } from "zod";
import {
    DeviceAuthDecisionRequestSchema,
    DeviceAuthErrorResponseSchema,
    DeviceAuthRequestInfoSchema,
    DeviceAuthStartRequestSchema,
    DeviceAuthStartResponseSchema,
    DeviceAuthTokenRequestSchema,
    DeviceAuthTokenResponseSchema,
} from "@halohive/protocol";

import { type Fastify } from "../../types";
import { resolveApiHotEndpointRateLimit } from "@/app/api/utils/apiRateLimitCatalog";
import { resolveEffectiveWebappUrl } from "@/app/serverUrls/effectiveServerUrls";
import {
    approveDeviceAuth,
    denyDeviceAuth,
    pollDeviceAuthToken,
    readDeviceAuthRequest,
    startDeviceAuth,
    type DeviceDecisionResult,
} from "@/app/auth/deviceAuth";

/** The web UI is served same-origin unless HALOHIVE_WEBAPP_URL / public server URL says otherwise. */
function resolveWebappUrl(request: any): string {
    const configured = resolveEffectiveWebappUrl(process.env);
    if (configured) return configured;
    const host = typeof request.headers?.host === "string" ? request.headers.host : "localhost:3005";
    const protocol = request.protocol === "https" ? "https" : "http";
    return `${protocol}://${host}`;
}

const decisionErrorSchema = z.object({ error: z.enum(["not-found", "expired", "already-decided"]) });

function sendDecision(reply: any, result: DeviceDecisionResult) {
    if (!result.ok) return reply.code(result.statusCode).send({ error: result.error });
    return reply.send(result.info);
}

export function registerDeviceAuthRoutes(app: Fastify): void {
    app.post(
        "/v1/auth/device",
        {
            config: { rateLimit: resolveApiHotEndpointRateLimit(process.env, "auth.device.start") },
            schema: { body: DeviceAuthStartRequestSchema.optional(), response: { 200: DeviceAuthStartResponseSchema } },
        },
        async (request, reply) => {
            const body = (request.body ?? {}) as z.infer<typeof DeviceAuthStartRequestSchema>;
            return reply.send(
                await startDeviceAuth({
                    label: body.label ?? null,
                    requestIp: typeof request.ip === "string" ? request.ip : null,
                    webappUrl: resolveWebappUrl(request),
                }),
            );
        },
    );

    app.post(
        "/v1/auth/device/token",
        {
            config: { rateLimit: resolveApiHotEndpointRateLimit(process.env, "auth.device.token") },
            schema: {
                body: DeviceAuthTokenRequestSchema,
                response: {
                    200: DeviceAuthTokenResponseSchema,
                    400: DeviceAuthErrorResponseSchema,
                    403: DeviceAuthErrorResponseSchema,
                    410: DeviceAuthErrorResponseSchema,
                },
            },
        },
        async (request, reply) => {
            const body = request.body as z.infer<typeof DeviceAuthTokenRequestSchema>;
            const result = await pollDeviceAuthToken({ deviceCode: body.deviceCode });
            if (!result.ok) return (reply as any).code(result.statusCode).send({ error: result.error });
            return reply.send({ token: result.token, account: result.account });
        },
    );

    app.get(
        "/v1/auth/device/:userCode",
        {
            preHandler: app.authenticate,
            config: { rateLimit: resolveApiHotEndpointRateLimit(process.env, "auth.device.lookup") },
            schema: {
                params: z.object({ userCode: z.string().max(32) }),
                response: { 200: DeviceAuthRequestInfoSchema, 404: z.object({ error: z.literal("not-found") }) },
            },
        },
        async (request, reply) => {
            const { userCode } = request.params as { userCode: string };
            const info = await readDeviceAuthRequest(userCode);
            if (!info) return reply.code(404).send({ error: "not-found" });
            return reply.send(info);
        },
    );

    app.post(
        "/v1/auth/device/approve",
        {
            preHandler: app.authenticate,
            config: { rateLimit: resolveApiHotEndpointRateLimit(process.env, "auth.device.lookup") },
            schema: {
                body: DeviceAuthDecisionRequestSchema,
                response: { 200: DeviceAuthRequestInfoSchema, 404: decisionErrorSchema, 409: decisionErrorSchema, 410: decisionErrorSchema },
            },
        },
        async (request, reply) => {
            const body = request.body as z.infer<typeof DeviceAuthDecisionRequestSchema>;
            return sendDecision(reply, await approveDeviceAuth({ userCode: body.userCode, accountId: request.userId }));
        },
    );

    app.post(
        "/v1/auth/device/deny",
        {
            preHandler: app.authenticate,
            config: { rateLimit: resolveApiHotEndpointRateLimit(process.env, "auth.device.lookup") },
            schema: {
                body: DeviceAuthDecisionRequestSchema,
                response: { 200: DeviceAuthRequestInfoSchema, 404: decisionErrorSchema, 409: decisionErrorSchema, 410: decisionErrorSchema },
            },
        },
        async (request, reply) => {
            const body = request.body as z.infer<typeof DeviceAuthDecisionRequestSchema>;
            return sendDecision(reply, await denyDeviceAuth({ userCode: body.userCode, accountId: request.userId }));
        },
    );
}
