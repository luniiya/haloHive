import { createHash } from "node:crypto";

import { beforeEach, describe, expect, it, vi } from "vitest";

import { createFakeRouteApp, createReplyStub, getRouteHandler } from "@/app/api/testkit/routeHarness";

const m = vi.hoisted(() => ({
    hiveFind: vi.fn(),
    sessionFind: vi.fn(),
    hiveUpsert: vi.fn(),
    hiveDelete: vi.fn(),
    kvFind: vi.fn(),
}));

vi.mock("@/storage/db", () => ({
    db: {
        publicHiveShare: { findUnique: m.hiveFind, upsert: m.hiveUpsert, deleteMany: m.hiveDelete },
        session: { findMany: m.sessionFind },
        userKVStore: { findUnique: m.kvFind },
    },
}));

vi.mock("@/modules/encrypt", () => ({
    encryptString: (path: string[], value: string) => new TextEncoder().encode(`${path.join("/")}|${value}`),
    decryptString: (path: string[], sealed: Uint8Array) => {
        const [key, value] = new TextDecoder().decode(sealed).split("|");
        if (key !== path.join("/")) throw new Error("wrong key");
        return value;
    },
}));

const opaque = (key: string) => createHash("sha256").update(`account-1\u0000${key}`).digest("hex").slice(0, 16);

const { isChatPath, registerPublicHiveShareRoutes } = await import("./registerPublicHiveShareRoutes");

describe("public Hive share routes", () => {
    beforeEach(() => vi.resetAllMocks());

    it("returns only the public Hive layout and active presence", async () => {
        m.hiveFind.mockResolvedValue({
            accountId: "account-1",
            account: { settings: JSON.stringify({ t: "plain", v: { officeLayout: { cols: 2, rows: 2, items: [{ id: "d", kind: "desk", project: "m1\u0000/work/hive" }] }, officeStyle: "pastel", hidden: "nope" } }) },
        });
        m.sessionFind.mockResolvedValue([
            {
                id: "s1",
                metadata: JSON.stringify({ flavor: "claude", machineId: "m1", path: "/work/hive", summary: { text: "Ship sharing" } }),
                thinking: true,
                pendingPermissionRequestCount: 0,
                pendingUserActionRequestCount: 0,
                runtimeActivityState: "active",
            },
        ]);
        m.kvFind.mockResolvedValue({ value: Buffer.from(JSON.stringify([{ id: "codex-1", harness: "codex", sessionId: null, lastSessionId: "s0", seatId: "sofa:0", lastWorkedAt: 5, secret: "no" }])) });
        const app = createFakeRouteApp();
        registerPublicHiveShareRoutes(app as any);
        const handler = getRouteHandler(app, "GET", "/v1/public-hive/:token");
        const reply = createReplyStub();

        const body = await handler({ params: { token: "secret" } }, reply);

        expect(m.hiveFind).toHaveBeenCalledWith(expect.objectContaining({ where: { tokenHash: createHash("sha256").update("secret").digest() } }));
        expect(m.sessionFind).toHaveBeenCalledWith(expect.objectContaining({ where: { accountId: "account-1", active: true, archivedAt: null } }));
        expect(body).toEqual({
            hive: {
                agents: [{ id: "codex-1", harness: "codex", sessionId: null, lastSessionId: "s0", seatId: "sofa:0", lastWorkedAt: 5 }],
                layout: { cols: 2, rows: 2, items: [{ id: "d", kind: "desk", project: opaque("m1\u0000/work/hive") }] },
                styleId: "pastel",
                sessions: [{ id: "s1", harness: "claude", project: opaque("m1\u0000/work/hive"), status: "working" }],
            },
        });
    });

    it("leaves chats out of the public Hive unless the owner shows them with sessions", async () => {
        const session = (id: string, path: string) => ({ id, metadata: JSON.stringify({ flavor: "claude", machineId: "m1", path }), thinking: false, pendingPermissionRequestCount: 0, pendingUserActionRequestCount: 0, runtimeActivityState: "idle" });
        const ids = async (v: Record<string, unknown>) => {
            m.hiveFind.mockResolvedValue({ accountId: "account-1", account: { settings: JSON.stringify({ t: "plain", v }) } });
            m.sessionFind.mockResolvedValue([session("code", "/work/hive"), session("chat", "/home/user/.config/lmchattydata/chat-1")]);
            const app = createFakeRouteApp();
            registerPublicHiveShareRoutes(app as any);
            const body = await getRouteHandler(app, "GET", "/v1/public-hive/:token")({ params: { token: "secret" } }, createReplyStub());
            return (body as { hive: { sessions: { id: string }[] } }).hive.sessions.map((s) => s.id);
        };
        expect(await ids({})).toEqual(["code"]);
        expect(await ids({ halohiveChatsWithSessions: true })).toEqual(["code", "chat"]);
    });

    it("isChatPath matches chat folders only", () => {
        expect(isChatPath("/home/user/.config/lmchattydata/c")).toBe(true);
        expect(isChatPath("C:\\Users\\user\\.config\\lmchattydata\\c")).toBe(true);
        expect(isChatPath("/home/user/.config/lmchattydata")).toBe(false);
        expect(isChatPath("/work/hive")).toBe(false);
        expect(isChatPath(null)).toBe(false);
    });

    const open = async (settings: string | null) => {
        m.hiveFind.mockResolvedValue({ accountId: "account-1", account: { settings } });
        m.sessionFind.mockResolvedValue([]);
        const app = createFakeRouteApp();
        registerPublicHiveShareRoutes(app as any);
        const reply = createReplyStub();
        const body = await getRouteHandler(app, "GET", "/v1/public-hive/:token")({ params: { token: "secret" } }, reply);
        return { body, reply };
    };

    it("shows the default office for an account without saved settings", async () => {
        expect((await open(null)).body).toEqual({ hive: { agents: [], layout: null, styleId: null, sessions: [] } });
    });

    it("is offline while the Hive is turned off or the settings are unreadable", async () => {
        for (const settings of [JSON.stringify({ t: "plain", v: { officeEnabled: false } }), "ciphertext"]) {
            expect((await open(settings)).reply.statusCode).toBe(404);
        }
        expect(m.sessionFind).not.toHaveBeenCalled();
    });

    it("shows the owner the same link again", async () => {
        const app = createFakeRouteApp();
        registerPublicHiveShareRoutes(app as any);
        const call = (method: "GET" | "POST") => (getRouteHandler(app, method, "/v1/account/hive-share") as any)({ userId: "account-1" }, createReplyStub());
        m.hiveUpsert.mockResolvedValue({ id: "h1", createdAt: new Date(0) });
        const { publicHiveShare } = await call("POST");
        m.hiveFind.mockResolvedValue({ id: "h1", createdAt: new Date(0), tokenSealed: m.hiveUpsert.mock.calls[0]![0].create.tokenSealed });

        expect((await call("GET")).publicHiveShare.token).toBe(publicHiveShare.token);
    });

    it("does not reveal anything for an unknown capability", async () => {
        m.hiveFind.mockResolvedValue(null);
        const app = createFakeRouteApp();
        registerPublicHiveShareRoutes(app as any);
        const handler = getRouteHandler(app, "GET", "/v1/public-hive/:token");
        const reply = createReplyStub();

        await handler({ params: { token: "gone" } }, reply);

        expect(reply.statusCode).toBe(404);
        expect(reply.send).toHaveBeenCalledWith({ error: "Public Hive not found" });
        expect(m.sessionFind).not.toHaveBeenCalled();
    });
});
