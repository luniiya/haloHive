import { beforeEach, describe, expect, it, vi } from "vitest";

import { createFakeRouteApp, createReplyStub, getRouteHandler } from "@/app/api/testkit/routeHarness";

const m = vi.hoisted(() => ({ find: vi.fn() }));

vi.mock("@/storage/db", () => ({ db: { publicSessionShare: { findUnique: m.find } } }));
vi.mock("@/app/share/accessControl", () => ({ isSessionOwner: async () => true }));
vi.mock("@/modules/encrypt", () => ({
    encryptString: (path: string[], value: string) => new TextEncoder().encode(`${path.join("/")}|${value}`),
    decryptString: (path: string[], sealed: Uint8Array) => {
        const [key, value] = new TextDecoder().decode(sealed).split("|");
        if (key !== path.join("/")) throw new Error("wrong key");
        return value;
    },
}));

const { registerPublicShareOwnerRoutes } = await import("./registerPublicShareOwnerRoutes");
const { sealShareToken } = await import("./sealedShareToken");

const row = (tokenSealed: Uint8Array | null) => ({ id: "p1", tokenSealed, expiresAt: null, maxUses: null, useCount: 0, isConsentRequired: false, createdAt: new Date(0), updatedAt: new Date(0) });

async function get() {
    const app = createFakeRouteApp();
    registerPublicShareOwnerRoutes(app as any);
    const reply = createReplyStub();
    await getRouteHandler(app, "GET", "/v1/sessions/:sessionId/public-share")({ userId: "a1", params: { sessionId: "s1" } }, reply);
    return reply.send.mock.calls[0]![0].publicShare;
}

describe("public session share owner routes", () => {
    beforeEach(() => vi.resetAllMocks());

    it("shows the owner the same link again", async () => {
        m.find.mockResolvedValue(row(sealShareToken("public_session_share", "s1", "secret")));
        expect((await get()).token).toBe("secret");
    });

    it("has no token for a link made before tokens were kept", async () => {
        m.find.mockResolvedValue(row(null));
        expect((await get()).token).toBeNull();
    });
});
