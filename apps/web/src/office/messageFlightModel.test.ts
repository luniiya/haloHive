import { describe, expect, it } from "vitest";

import { addFlight, agentCall, arcAt, arcBetween, arcDots, arcHeading, ARRIVAL_MS, COOLDOWN_MS, FLIGHT_MS, flightEnds, flightPhase, FLIGHTS_KEPT, spawnedSession, toolCallsIn, toolResultIn, type MessageFlight } from "./messageFlightModel";

const agent = (content: unknown) => ({ t: "plain", v: { role: "agent", content } });
const flight = (over: Partial<MessageFlight> = {}): MessageFlight => ({ key: "k1", from: "a", to: "b", kind: "message", label: "ping!", at: 1000, ...over });

describe("agentCall", () => {
    it("reads each tool that reaches another session", () => {
        const to = (tool: string) => agentCall(`mcp__halohive__${tool}`, { sessionId: "s2" });
        expect(to("session_message_send")).toEqual({ kind: "message", label: "ping!", to: "s2" });
        for (const tool of ["session_status_get", "session_messages_recent_get", "session_transcript_get"]) expect(to(tool)).toEqual({ kind: "inspect", label: "check", to: "s2" });
        expect(to("session_stop")).toEqual({ kind: "inspect", label: "stop!", to: "s2" });
    });

    it("knows the tool under every provider's prefix", () => {
        for (const name of ["session_message_send", "halohive__session_message_send", "halohive_session_message_send"]) expect(agentCall(name, { sessionId: "s2" })?.to).toBe("s2");
    });

    it("looks inside action_execute, with its input as an object or as JSON text", () => {
        const input = { sessionId: "s2", message: "hi" };
        expect(agentCall("mcp__halohive__action_execute", { actionId: "session.message.send", input })?.to).toBe("s2");
        expect(agentCall("mcp__halohive__action_execute", { actionId: "session.message.send", input: JSON.stringify(input) })?.to).toBe("s2");
        expect(agentCall("mcp__halohive__action_execute", { actionId: "machines.list", input: {} })).toBeNull();
        expect(agentCall("mcp__halohive__action_execute", null)).toBeNull();
    });

    it("has no target for a spawn or when the session is left out", () => {
        expect(agentCall("mcp__halohive__session_spawn_new", { sessionId: "s2" })).toEqual({ kind: "spawn", label: "spawn!", to: null });
        expect(agentCall("mcp__halohive__session_status_get", {})?.to).toBeNull();
    });

    it("ignores other tools, also other servers' tools of the same name", () => {
        expect(agentCall("Bash", { command: "ls" })).toBeNull();
        expect(agentCall("mcp__other__session_stop", { sessionId: "s2" })).toBeNull();
        expect(agentCall("constructor", {})).toBeNull();
    });
});

describe("reading messages", () => {
    it("finds the calls in ACP and Claude output messages", () => {
        expect(toolCallsIn("m", 1, agent({ type: "acp", data: { type: "tool-call", callId: "c1", name: "Read", input: { path: "a" } } }))).toEqual([{ callId: "c1", name: "Read", input: { path: "a" } }]);
        const blocks = ["c1", "c2"].map((id) => ({ type: "tool_use", id, name: "Bash", input: {} }));
        expect(toolCallsIn("m", 1, agent({ type: "output", data: { type: "assistant", message: { content: blocks } } })).map((c) => c.callId)).toEqual(["c1", "c2"]);
        expect(toolCallsIn("m", 1, null)).toEqual([]);
    });

    it("finds a call's result in a later message, and only that call's", () => {
        const content = agent({ type: "acp", data: { type: "tool-result", callId: "c1", output: "done" } });
        expect(toolResultIn("c1", content)).toEqual({ text: "done", isError: false });
        expect(toolResultIn("c2", content)).toBeNull();
    });

    it("reads the new session's id, however deep the JSON is wrapped", () => {
        const result = { ok: true, result: { type: "success", sessionId: "new1", created: true } };
        const read = (text: string, isError = false) => spawnedSession({ text, isError }, "me");
        expect(read(JSON.stringify(result, null, 2))).toBe("new1");
        expect(read(JSON.stringify({ text: JSON.stringify(result) }))).toBe("new1");
        expect(read(JSON.stringify({ sessionId: "me", session: { sessionId: "new1" } }))).toBe("new1");
        expect(read(JSON.stringify(result), true)).toBeNull();
        expect(read(JSON.stringify({ ok: false, sessionId: "new1" }))).toBeNull();
        expect(read("approval requested")).toBeNull();
    });
});

describe("addFlight", () => {
    it("adds a call once and never one to itself", () => {
        const list = addFlight([], flight());
        expect(addFlight(list, flight({ at: 99_000 }))).toBe(list);
        expect(addFlight(list, flight({ key: "k2", to: "a" }))).toBe(list);
    });

    it("drops repeats of a pair during the cooldown", () => {
        const check = { kind: "inspect", label: "check" } as const;
        const list = addFlight([], flight(check));
        const again = (over: Partial<MessageFlight>) => addFlight(list, flight({ ...check, key: "k2", at: 1000 + COOLDOWN_MS.inspect - 1, ...over }));
        expect(again({})).toBe(list);
        expect(again({ at: 1000 + COOLDOWN_MS.inspect })).toHaveLength(2);
        expect(again({ to: "c" })).toHaveLength(2);
        expect(again({ from: "b", to: "a" })).toHaveLength(2);
        expect(again({ label: "stop!" })).toHaveLength(2);
    });

    it("forgets the oldest", () => {
        let list: readonly MessageFlight[] = [];
        for (let i = 0; i < FLIGHTS_KEPT + 5; i++) list = addFlight(list, flight({ key: `k${i}`, at: i * 10_000 }));
        expect(list).toHaveLength(FLIGHTS_KEPT);
        expect(list[0]!.key).toBe("k5");
    });
});

describe("flightPhase", () => {
    it("flies, arrives, then is gone", () => {
        expect(flightPhase(1000, 999)).toBeNull();
        expect(flightPhase(1000, 1000)).toEqual({ phase: "fly", t: 0 });
        expect(flightPhase(1000, 1000 + FLIGHT_MS / 2)).toEqual({ phase: "fly", t: 0.5 });
        expect(flightPhase(1000, 1000 + FLIGHT_MS)).toEqual({ phase: "arrive", t: 0 });
        expect(flightPhase(1000, 1000 + FLIGHT_MS + ARRIVAL_MS)).toBeNull();
    });
});

describe("arc", () => {
    const from = { x: 20, y: 100 };
    const to = { x: 180, y: 120 };

    it("starts and ends at the agents and lobs over the middle", () => {
        const arc = arcBetween(from, to);
        expect(arcAt(arc, 0)).toEqual(from);
        expect(arcAt(arc, 1)).toEqual(to);
        expect(arcAt(arc, 0.5).y).toBeLessThan(80);
        expect(arcHeading(arc, 0).y).toBeLessThan(0);
        expect(arcHeading(arc, 1).y).toBeGreaterThan(0);
    });

    it("bows sideways between desks above each other", () => {
        expect(Math.abs(arcAt(arcBetween({ x: 50, y: 40 }, { x: 50, y: 200 }), 0.5).x - 50)).toBeGreaterThan(15);
    });

    it("stays below the top of the room", () => {
        for (const { p } of arcDots(arcBetween({ x: 10, y: 30 }, { x: 600, y: 30 }), 4)) expect(p.y).toBeGreaterThanOrEqual(8);
    });

    it("dots run evenly from end to end, also when both ends meet", () => {
        const dots = arcDots(arcBetween(from, to), 2);
        expect(dots[0]!.p).toEqual(from);
        expect(dots.at(-1)!.p).toEqual(to);
        expect(arcDots(arcBetween(from, from), 2).every(({ p }) => Number.isFinite(p.x) && Number.isFinite(p.y))).toBe(true);
    });
});

describe("flightEnds", () => {
    const a = { x: 1, y: 1 };
    const b = { x: 9, y: 9 };
    const door = { x: 5, y: 0 };
    it("goes from agent to agent", () => {
        expect(flightEnds(flight(), new Map([["a", a], ["b", b]]), door)).toEqual({ from: a, to: b, met: true });
    });
    it("uses the door for whoever is not in the room", () => {
        expect(flightEnds(flight(), new Map([["a", a]]), door)).toEqual({ from: a, to: door, met: false });
        expect(flightEnds(flight({ to: null }), new Map([["a", a]]), door)).toEqual({ from: a, to: door, met: false });
        expect(flightEnds(flight(), new Map([["b", b]]), door)).toEqual({ from: door, to: b, met: true });
        expect(flightEnds(flight(), new Map(), door)).toBeNull();
    });
});
