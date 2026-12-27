import { describe, expect, it } from "vitest";

import type { SessionRow } from "@/api/sessions";
import { buildInbox, hasUnseenCompletion, inboxReason, viewedCursor } from "./inboxModel";

const row = (over: Partial<SessionRow> = {}): SessionRow => ({
    id: "s",
    seq: 10,
    createdAt: 0,
    updatedAt: 0,
    active: false,
    activeAt: 0,
    archivedAt: null,
    metadata: null,
    metadataVersion: 1,
    agentState: null,
    agentStateVersion: 1,
    ...over,
});

describe("hasUnseenCompletion", () => {
    it("uses the ready event seq when present", () => {
        expect(hasUnseenCompletion(row({ latestReadyEventSeq: 9, lastViewedSessionSeq: 5 }))).toBe(true);
        expect(hasUnseenCompletion(row({ latestReadyEventSeq: 9, lastViewedSessionSeq: 9 }))).toBe(false);
        expect(hasUnseenCompletion(row({ latestReadyEventSeq: 9 }))).toBe(true);
    });
    it("falls back to a completed turn, unless newer activity started another", () => {
        expect(hasUnseenCompletion(row({ latestTurnStatus: "completed", lastViewedSessionSeq: 4 }))).toBe(true);
        expect(hasUnseenCompletion(row({ latestTurnStatus: "completed", latestTurnStatusObservedAt: 1000, meaningfulActivityAt: 5000 }))).toBe(false);
        expect(hasUnseenCompletion(row({ latestTurnStatus: "running" }))).toBe(false);
    });
});

describe("inboxReason", () => {
    const failedIssue = { v: 1, scope: "primary_session", status: "failed" };
    it("ranks pending requests first, even while working", () => {
        expect(inboxReason(row({ pendingPermissionRequestCount: 1, thinking: true }))).toBe("needs-you");
        expect(inboxReason(row({ pendingUserActionRequestCount: 1 }))).toBe("needs-you");
    });
    it("skips working, archived and seen sessions", () => {
        expect(inboxReason(row({ latestReadyEventSeq: 9, thinking: true }))).toBeNull();
        expect(inboxReason(row({ latestReadyEventSeq: 9, archivedAt: 1 }))).toBeNull();
        expect(inboxReason(row({ latestReadyEventSeq: 9, lastViewedSessionSeq: 10 }))).toBeNull();
        expect(inboxReason(row({ latestReadyEventSeq: 9, runtimeActivityActiveCount: 1, runtimeActivityState: "unknown" }))).toBeNull();
    });
    it("failed turns show while active or unseen", () => {
        expect(inboxReason(row({ latestTurnStatus: "failed", lastRuntimeIssue: failedIssue, active: true, lastViewedSessionSeq: 10 }))).toBe("failed");
        expect(inboxReason(row({ latestTurnStatus: "failed", lastRuntimeIssue: failedIssue, latestReadyEventSeq: 10 }))).toBe("failed");
        expect(inboxReason(row({ latestTurnStatus: "failed", lastRuntimeIssue: failedIssue, lastViewedSessionSeq: 10 }))).toBeNull();
        expect(inboxReason(row({ latestTurnStatus: "failed", lastRuntimeIssue: { ...failedIssue, scope: "subagent" }, active: true }))).toBeNull();
    });
    it("ready for review", () => {
        expect(inboxReason(row({ latestReadyEventSeq: 9 }))).toBe("ready");
    });
});

it("buildInbox groups and sorts by activity", () => {
    const inbox = buildInbox([
        row({ id: "a", latestReadyEventSeq: 9, meaningfulActivityAt: 1 }),
        row({ id: "b", latestReadyEventSeq: 9, meaningfulActivityAt: 5 }),
        row({ id: "c", pendingPermissionRequestCount: 2 }),
        row({ id: "d", lastViewedSessionSeq: 10 }),
    ]);
    expect(inbox["needs-you"].map((r) => r.id)).toEqual(["c"]);
    expect(inbox.ready.map((r) => r.id)).toEqual(["b", "a"]);
    expect(inbox.count).toBe(3);
});

it("viewedCursor publishes only forward", () => {
    expect(viewedCursor(row({ lastViewedSessionSeq: 4 }))).toBe(10);
    expect(viewedCursor(row({ lastViewedSessionSeq: 10 }))).toBeNull();
    expect(viewedCursor(row())).toBe(10);
});
