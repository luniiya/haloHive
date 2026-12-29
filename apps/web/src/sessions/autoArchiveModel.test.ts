import { describe, expect, it } from "vitest";

import type { SessionRow } from "@/api/sessions";
import { AUTO_ARCHIVE_AFTER_MS, staleSessions } from "./autoArchiveModel";

const H = 60 * 60 * 1000;
const row = (id: string, at: number, extra: Partial<SessionRow> = {}): SessionRow =>
    ({ id, active: false, archivedAt: null, updatedAt: at, activeAt: at, ...extra }) as SessionRow;

describe("staleSessions", () => {
    it("archives stopped sessions idle for more than 25 hours", () => {
        expect(AUTO_ARCHIVE_AFTER_MS).toBe(25 * H);
        const now = 100 * H;
        const rows = [row("old", now - 26 * H), row("fresh", now - 24 * H), row("running", now - 30 * H, { active: true }), row("done", now - 30 * H, { archivedAt: 1 }), row("pinned", now - 30 * H), row("asks", now - 30 * H, { pendingPermissionRequestCount: 1 })];
        expect(staleSessions(rows, new Set(["pinned"]), now).map((r) => r.id)).toEqual(["old"]);
    });

    it("counts meaningful activity, not just the last update", () => {
        const now = 100 * H;
        expect(staleSessions([row("a", now - 30 * H, { meaningfulActivityAt: now - H })], new Set(), now)).toEqual([]);
    });

    it("never archives chats", () => {
        const now = 100 * H;
        const chat = row("chat", now - 300 * H, { metadata: JSON.stringify({ path: "/home/user/.config/lmchattydata/chat-1" }) });
        const inWorkspace = row("ws", now - 300 * H, { metadata: JSON.stringify({ path: "/home/user/.config/lmchattydata/school/chat-2" }) });
        const coding = row("code", now - 300 * H, { metadata: JSON.stringify({ path: "/home/user/code/app" }) });
        expect(staleSessions([chat, inWorkspace, coding], new Set(), now).map((r) => r.id)).toEqual(["code"]);
    });
});
