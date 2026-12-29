import { createHash, randomBytes } from "crypto";

import { openPlainAccountSettingsDbValue } from "@/app/encryption/accountSettingsStorage";
import { resolveApiHotEndpointRateLimit } from "@/app/api/utils/apiRateLimitCatalog";
import { db } from "@/storage/db";
import { z } from "zod";

import { type Fastify } from "../../types";
import { openShareToken, sealShareToken } from "./sealedShareToken";

type HiveSession = {
    id: string;
    harness: string | null;
    project: string | null;
    status: "needs-you" | "working" | "online";
};

function object(value: unknown): Record<string, unknown> {
    return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function text(value: unknown): string | null {
    return typeof value === "string" && value.trim() ? value.trim() : null;
}

/** Visitors only need to match agents to desks, so machine ids and folder paths are replaced by an opaque key. */
function opaqueProject(accountId: string, project: string): string {
    return createHash("sha256").update(`${accountId}\u0000${project}`, "utf8").digest("hex").slice(0, 16);
}

function publicLayout(accountId: string, layout: unknown): unknown {
    const { items } = object(layout);
    if (!Array.isArray(items)) return null;
    return {
        ...object(layout),
        items: items.map((item) => {
            const project = text(object(item).project);
            return project ? { ...object(item), project: opaqueProject(accountId, project) } : item;
        }),
    };
}

/** The key the web app saves "who is in the office" under (see apps/web/src/office/agentPool.ts). */
const AGENT_POOL_KEY = "hive-agents";

/** The owner's office pool, rebuilt field by field so nothing else stored with it can leak. */
function publicAgents(value: Uint8Array | null | undefined): unknown[] {
    if (!value) return [];
    try {
        const list = JSON.parse(Buffer.from(value).toString("utf8")) as unknown;
        if (!Array.isArray(list)) return [];
        return list.slice(0, 100).map((entry) => {
            const a = object(entry);
            return { id: text(a.id), harness: text(a.harness), sessionId: text(a.sessionId), lastSessionId: text(a.lastSessionId), seatId: text(a.seatId), lastWorkedAt: typeof a.lastWorkedAt === "number" ? a.lastWorkedAt : 0 };
        });
    } catch {
        return [];
    }
}

/** Chats (web Chat tab) run in `<home>/.config/lmchattydata/<chat>`; the Hive leaves them out unless the owner shows them with sessions. */
export function isChatPath(path: string | null): boolean {
    if (!path) return false;
    const p = path.replace(/\\/g, "/");
    return p.startsWith("~/.config/lmchattydata/") || p.includes("/.config/lmchattydata/");
}

function metadataPath(raw: string): string | null {
    try {
        return text(object(JSON.parse(raw)).path);
    } catch {
        return null;
    }
}

function hiveSession(accountId: string, row: {
    id: string;
    metadata: string;
    thinking: boolean;
    pendingPermissionRequestCount: number;
    pendingUserActionRequestCount: number;
    runtimeActivityState: string;
}): HiveSession {
    let metadata: Record<string, unknown> = {};
    try {
        metadata = object(JSON.parse(row.metadata));
    } catch {
        // Broken legacy metadata should not prevent the public office from loading.
    }
    const path = text(metadata.path);
    const machineId = text(metadata.machineId);
    const project = machineId && path ? opaqueProject(accountId, `${machineId}\u0000${path.length > 1 ? path.replace(/\/+$/, "") : path}`) : null;
    const needsYou = row.pendingPermissionRequestCount > 0 || row.pendingUserActionRequestCount > 0;
    return {
        id: row.id,
        harness: text(metadata.flavor),
        project,
        status: needsYou ? "needs-you" : row.thinking || row.runtimeActivityState === "active" ? "working" : "online",
    };
}

const HiveShareTokenParamsSchema = z.object({ token: z.string().min(1).max(256) });

/** Account-scoped capability links for a read-only, anonymous Hive view: no titles, paths or machine ids. */
export function registerPublicHiveShareRoutes(app: Fastify): void {
    app.get("/v1/account/hive-share", {
        preHandler: app.authenticate,
        config: { rateLimit: resolveApiHotEndpointRateLimit(process.env, "share.public.manage") },
    }, async (request) => {
        const share = await db.publicHiveShare.findUnique({ where: { accountId: request.userId }, select: { id: true, createdAt: true, tokenSealed: true } });
        if (!share) return { publicHiveShare: null };
        const token = openShareToken("public_hive_share", request.userId, share.tokenSealed);
        return { publicHiveShare: { id: share.id, createdAt: share.createdAt.getTime(), ...(token ? { token } : {}) } };
    });

    app.post("/v1/account/hive-share", {
        preHandler: app.authenticate,
        config: { rateLimit: resolveApiHotEndpointRateLimit(process.env, "share.public.manage") },
    }, async (request) => {
        const token = randomBytes(32).toString("hex");
        const tokenHash = createHash("sha256").update(token, "utf8").digest();
        const tokenSealed = sealShareToken("public_hive_share", request.userId, token);
        const share = await db.publicHiveShare.upsert({
            where: { accountId: request.userId },
            create: { accountId: request.userId, tokenHash, tokenSealed },
            update: { tokenHash, tokenSealed },
            select: { id: true, createdAt: true },
        });
        return { publicHiveShare: { id: share.id, token, createdAt: share.createdAt.getTime() } };
    });

    app.delete("/v1/account/hive-share", {
        preHandler: app.authenticate,
        config: { rateLimit: resolveApiHotEndpointRateLimit(process.env, "share.public.manage") },
    }, async (request) => {
        await db.publicHiveShare.deleteMany({ where: { accountId: request.userId } });
        return { success: true };
    });

    app.get("/v1/public-hive/:token", {
        config: { rateLimit: resolveApiHotEndpointRateLimit(process.env, "share.public.hive") },
        schema: { params: HiveShareTokenParamsSchema },
    }, async (request, reply) => {
        const tokenHash = createHash("sha256").update(request.params.token, "utf8").digest();
        const share = await db.publicHiveShare.findUnique({
            where: { tokenHash },
            select: { accountId: true, account: { select: { settings: true } } },
        });
        if (!share) return reply.code(404).send({ error: "Public Hive not found" });

        // an account that never saved settings has the default office; settings the server cannot read stay private
        const stored = share.account.settings;
        const settings = stored ? openPlainAccountSettingsDbValue({ accountId: share.accountId, dbValue: stored }) : null;
        if (stored && !settings) return reply.code(404).send({ error: "Public Hive not found" });
        const values = object(settings?.t === "plain" ? settings.v : null);
        // turning the Hive off also takes the public link offline
        if (values.officeEnabled === false) return reply.code(404).send({ error: "Public Hive not found" });
        const rows = await db.session.findMany({
            where: { accountId: share.accountId, active: true, archivedAt: null },
            select: {
                id: true,
                metadata: true,
                thinking: true,
                pendingPermissionRequestCount: true,
                pendingUserActionRequestCount: true,
                runtimeActivityState: true,
            },
        });
        const pool = await db.userKVStore.findUnique({
            where: { accountId_key: { accountId: share.accountId, key: AGENT_POOL_KEY } },
            select: { value: true },
        });
        return {
            hive: {
                agents: publicAgents(pool?.value),
                layout: publicLayout(share.accountId, values.officeLayout),
                styleId: typeof values.officeStyle === "string" ? values.officeStyle : null,
                sessions: rows
                    .filter((row) => values.halohiveChatsWithSessions === true || !isChatPath(metadataPath(row.metadata)))
                    .map((row) => hiveSession(share.accountId, row)),
            },
        };
    });
}
