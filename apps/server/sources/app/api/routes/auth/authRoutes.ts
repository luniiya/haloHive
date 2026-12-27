import { type Fastify } from "../../types";
import { registerPasswordAuthRoutes } from "./registerPasswordAuthRoutes";
import { registerDeviceAuthRoutes } from "./registerDeviceAuthRoutes";
import { z } from "zod";

export function authRoutes(app: Fastify): void {
    app.get(
        "/v1/auth/ping",
        {
            preHandler: app.authenticate,
            schema: {
                response: {
                    200: z.object({ ok: z.literal(true) }),
                },
            },
        },
        async (_request, reply) => {
            return reply.send({ ok: true });
        },
    );

    registerPasswordAuthRoutes(app);
    registerDeviceAuthRoutes(app);
}
