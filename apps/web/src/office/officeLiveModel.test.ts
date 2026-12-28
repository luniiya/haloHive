import { describe, expect, it } from "vitest";

import { activityKind, BADGE_LINGER_MS, badgeAt, NO_LIVE, trackMessage } from "./officeLiveModel";

const acp = (data: unknown) => ({ id: "m", seq: 1, content: { t: "plain", v: { role: "agent", content: { type: "acp", data } } } });
const call = (callId: string, name: string, input: unknown = {}) => acp({ type: "tool-call", callId, name, input });
const result = (callId: string, output: unknown, isError = false) => acp({ type: "tool-result", callId, output, isError });

describe("activityKind", () => {
    it("sorts tools into badges", () => {
        const kinds = { Edit: "editing", Write: "editing", Bash: "running", Read: "reading", Grep: "reading", WebFetch: "web", Task: "spawning", Agent: "spawning", mcp__halohive__session_message_send: "messaging", mcp__halohive__session_spawn_new: "spawning", mcp__halohive__session_status_get: "reading" };
        for (const [name, kind] of Object.entries(kinds)) expect([name, activityKind(name, {})]).toEqual([name, kind]);
    });
    it("has none for to-do lists and unknown tools", () => {
        for (const name of ["TodoWrite", "TaskCreate", "TaskUpdate", "Frobnicate"]) expect(activityKind(name, {})).toBeNull();
    });
});

describe("badges", () => {
    it("lasts while the call runs and a moment after", () => {
        const running = trackMessage(NO_LIVE, "a", call("c1", "Bash"), 1000);
        expect(badgeAt(running.activity.a, 900_000)).toBe("running");
        const done = trackMessage(running, "a", result("c1", "ok"), 2000);
        expect(badgeAt(done.activity.a, 2000 + BADGE_LINGER_MS - 1)).toBe("running");
        expect(badgeAt(done.activity.a, 2000 + BADGE_LINGER_MS)).toBeNull();
        expect(badgeAt(undefined, 0)).toBeNull();
    });
    it("follows the newest call and ignores an older one's result", () => {
        let live = trackMessage(NO_LIVE, "a", call("c1", "Bash"), 1000);
        live = trackMessage(live, "a", call("c2", "Edit"), 1100);
        live = trackMessage(live, "a", result("c1", "ok"), 1200);
        expect(live.activity.a).toEqual({ callId: "c2", kind: "editing", doneAt: null });
    });
    it("returns the same state for messages without tools", () => {
        expect(trackMessage(NO_LIVE, "a", acp({ type: "message", message: "hi" }), 1)).toBe(NO_LIVE);
    });
});

describe("flights", () => {
    const send = call("c1", "mcp__halohive__session_message_send", { sessionId: "b", message: "hi" });

    it("fly when a session messages another", () => {
        expect(trackMessage(NO_LIVE, "a", send, 1000).flights).toEqual([{ key: "c1", from: "a", to: "b", kind: "message", label: "ping!", at: 1000 }]);
    });
    it("do not fly to the sender or for messages caught up later", () => {
        expect(trackMessage(NO_LIVE, "b", send, 1000).flights).toEqual([]);
        expect(trackMessage(NO_LIVE, "a", call("c1", "mcp__halohive__session_status_get"), 1000).flights).toEqual([]);
        expect(trackMessage(NO_LIVE, "a", send, 1000, false).flights).toEqual([]);
    });
    it("wait for a spawn's result to know the new session", () => {
        const asked = trackMessage(NO_LIVE, "a", call("c1", "mcp__halohive__session_spawn_new", { prompt: "x" }), 1000);
        expect(asked.flights).toEqual([]);
        const made = [{ type: "text", text: JSON.stringify({ type: "success", sessionId: "new1" }) }];
        expect(trackMessage(asked, "b", result("c1", made), 2000).flights).toEqual([]);
        const done = trackMessage(asked, "a", result("c1", made), 3000);
        expect(done.flights).toEqual([{ key: "c1", from: "a", to: "new1", kind: "spawn", label: "spawn!", at: 3000 }]);
        expect(done.spawning).toEqual({});
    });
    it("skip a spawn that failed", () => {
        const asked = trackMessage(NO_LIVE, "a", call("c1", "mcp__halohive__session_spawn_new"), 1000);
        const failed = trackMessage(asked, "a", result("c1", "no machine", true), 2000);
        expect(failed.flights).toEqual([]);
        expect(failed.spawning).toEqual({});
    });
});
