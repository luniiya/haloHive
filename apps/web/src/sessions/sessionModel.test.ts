import { describe, expect, it } from "vitest";

import type { SessionRow } from "@/api/sessions";
import { applySessionUpdate, displayPath, hostPath, parseMetadata, quietSince, relativeTime, sessionLinkTarget, sessionStatus, sessionTitle, sortSessions } from "./sessionModel";

const row = (over: Partial<SessionRow>): SessionRow => ({
    id: "s",
    seq: 0,
    createdAt: 0,
    updatedAt: 0,
    active: false,
    activeAt: 0,
    archivedAt: null,
    metadata: null,
    metadataVersion: 0,
    agentState: null,
    agentStateVersion: 0,
    ...over,
});

describe("metadata", () => {
    it("parses JSON and survives garbage", () => {
        expect(parseMetadata('{"path":"/a"}')).toEqual({ path: "/a" });
        expect(parseMetadata("nope")).toEqual({});
        expect(parseMetadata("[1]")).toEqual({});
        expect(parseMetadata(null)).toEqual({});
    });

    it("picks summary, then name, then folder", () => {
        expect(sessionTitle({ summary: { text: " Fix bug " }, name: "n", path: "/a/b" })).toBe("Fix bug");
        expect(sessionTitle({ name: "n", path: "/a/b" })).toBe("n");
        expect(sessionTitle({ path: "/a/proj/" })).toBe("proj");
        expect(sessionTitle({})).toBe("");
    });

    it("shortens paths under home", () => {
        expect(displayPath({ path: "/home/u/proj", homeDir: "/home/u" })).toBe("~/proj");
        expect(displayPath({ path: "/home/user2", homeDir: "/home/u" })).toBe("/home/user2");
    });

    it("writes the location ssh style", () => {
        expect(hostPath({ host: "devbox", path: "/home/u/proj", homeDir: "/home/u" })).toBe("devbox:~/proj");
        expect(hostPath({ host: "devbox" })).toBe("devbox");
        expect(hostPath({ path: "/srv" })).toBe("/srv");
    });
});

describe("status and sorting", () => {
    it("ranks needs-you above working above online", () => {
        expect(sessionStatus({ active: true, pendingPermissionRequestCount: 1 })).toBe("needs-you");
        expect(sessionStatus({ active: true, thinking: true })).toBe("working");
        expect(sessionStatus({ active: true, runtimeActivityState: "active" })).toBe("working");
        expect(sessionStatus({ active: true, runtimeActivityState: "idle" })).toBe("online");
        expect(sessionStatus({ active: true })).toBe("online");
        expect(sessionStatus({ active: false })).toBe("offline");
        expect(sessionStatus({ active: false, thinking: true })).toBe("offline");
        expect(sessionStatus({ active: false, runtimeActivityState: "active" })).toBe("offline");
        expect(sessionStatus({ active: false, pendingPermissionRequestCount: 1 })).toBe("offline");
    });

    it("puts live sessions first, then newest, and hides archived", () => {
        const sorted = sortSessions([
            row({ id: "old", updatedAt: 1 }),
            row({ id: "new", updatedAt: 5 }),
            row({ id: "live", active: true, updatedAt: 0 }),
            row({ id: "gone", archivedAt: 3, updatedAt: 9 }),
        ]);
        expect(sorted.map((r) => r.id)).toEqual(["live", "new", "old"]);
    });
});

describe("applySessionUpdate", () => {
    it("takes newer metadata and copies projection fields", () => {
        const next = applySessionUpdate(row({ metadataVersion: 1, metadata: "old" }), {
            metadata: { value: "new", version: 2 },
            thinking: true,
            active: true,
        });
        expect(next).toMatchObject({ metadata: "new", metadataVersion: 2, thinking: true, active: true });
    });

    it("ignores stale metadata and leaves missing fields alone", () => {
        const next = applySessionUpdate(row({ metadataVersion: 3, metadata: "keep", active: true }), {
            metadata: { value: "stale", version: 2 },
        });
        expect(next).toMatchObject({ metadata: "keep", active: true });
    });

    it("derives thinking from a pushed turn status, as the stored row does", () => {
        const start = applySessionUpdate(row({ active: true }), { latestTurnStatus: "in_progress" });
        expect(start.thinking).toBe(true);
        expect(sessionStatus(start)).toBe("working");
        expect(applySessionUpdate(start, { latestTurnStatus: "completed" }).thinking).toBe(false);
        expect(applySessionUpdate(start, { latestTurnStatus: "something-new" }).thinking).toBe(true);
    });
});

describe("relativeTime", () => {
    it("formats short spans", () => {
        const now = 1_000_000_000;
        expect(relativeTime(now - 10_000, now)).toBe("now");
        expect(relativeTime(now - 5 * 60_000, now)).toBe("5m");
        expect(relativeTime(now - 3 * 3_600_000, now)).toBe("3h");
        expect(relativeTime(now - 2 * 86_400_000, now)).toBe("2d");
    });
});

describe("sessionLinkTarget", () => {
    it("opens a session", () => {
        expect(sessionLinkTarget("/", "a")).toBe("/s/a");
        expect(sessionLinkTarget("/s/b", "a")).toBe("/s/a");
    });
    it("closes the open one", () => {
        expect(sessionLinkTarget("/s/a", "a")).toBe("/");
        expect(sessionLinkTarget("/s/a/", "a")).toBe("/");
        expect(sessionLinkTarget("/s/ab", "a")).toBe("/s/a");
    });
});

it("counts a session as quiet from its last message or the end of its last turn, whichever came later", () => {
    expect(quietSince(row({ updatedAt: 5 }))).toBe(5);
    expect(quietSince(row({ updatedAt: 9, meaningfulActivityAt: 5, latestTurnStatusObservedAt: 7, latestReadyEventAt: null }))).toBe(7);
    // the heartbeat of an open session is no activity
    expect(quietSince(row({ updatedAt: 5, activeAt: 99 }))).toBe(5);
});
