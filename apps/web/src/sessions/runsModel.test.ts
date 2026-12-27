import { describe, expect, it } from "vitest";

import { agentOfRun, canStart, formatDuration, isRunActive, machineRunRows, resultText, runRows, runStartRequest, type RunState } from "./runsModel";

const run = (o: Partial<RunState>): RunState => ({ runId: "r", intent: "plan", status: "succeeded", startedAtMs: 0, ...o });

it("isRunActive treats an idle long-lived run as not working", () => {
    expect(isRunActive({ status: "running" })).toBe(true);
    expect(isRunActive({ status: "running", runClass: "long_lived", turnInFlight: false })).toBe(false);
    expect(isRunActive({ status: "running", runClass: "long_lived", turnInFlight: true })).toBe(true);
    expect(isRunActive({ status: "failed" })).toBe(false);
});

it("agentOfRun reads built-in and other targets", () => {
    expect(agentOfRun({ backendTarget: { kind: "builtInAgent", agentId: "codex" } })).toBe("codex");
    expect(agentOfRun({ backendTarget: { kind: "acp", catalogId: "x" } })).toBe("x");
    expect(agentOfRun({})).toBe("");
});

it("runRows puts running first, then newest", () => {
    const rows = runRows([
        run({ runId: "old", startedAtMs: 1 }),
        run({ runId: "new", startedAtMs: 3, error: { code: "boom" }, status: "failed" }),
        run({ runId: "live", startedAtMs: 2, status: "running", display: { title: " Fix it " } }),
    ]);
    expect(rows.map((r) => r.id)).toEqual(["live", "new", "old"]);
    expect(rows[0]).toMatchObject({ title: "Fix it", active: true });
    expect(rows[1]?.error).toBe("boom");
});

it("formatDuration", () => {
    expect(formatDuration(12_400)).toBe("12s");
    expect(formatDuration(245_000)).toBe("4m 05s");
    expect(formatDuration(3_720_000)).toBe("1h 02m");
    expect(formatDuration(-5)).toBe("0s");
});

it("runStartRequest matches the launcher defaults", () => {
    expect(runStartRequest({ intent: "review", agent: "claude", instructions: " ", sessionId: "s" })).toEqual({
        intent: "review",
        backendTarget: { kind: "builtInAgent", agentId: "claude" },
        instructions: "",
        permissionMode: "read_only",
        retentionPolicy: "resumable",
        runClass: "bounded",
        ioMode: "streaming",
        launchOrigin: { kind: "session", sessionId: "s" },
    });
    expect(runStartRequest({ intent: "delegate", agent: "codex", instructions: "do x", sessionId: "s" })).toMatchObject({ permissionMode: "workspace_write", retentionPolicy: "ephemeral", ioMode: "request_response" });
});

it("canStart needs instructions except for a review", () => {
    expect(canStart("review", "claude", "")).toBe(true);
    expect(canStart("plan", "claude", "  ")).toBe(false);
    expect(canStart("plan", "", "x")).toBe(false);
    expect(canStart("delegate", "claude", "x")).toBe(true);
});

it("resultText digs out text", () => {
    expect(resultText(null)).toBeNull();
    expect(resultText({ content: [{ type: "text", text: "a" }, { text: "b" }] })).toBe("a\n\nb");
    expect(resultText({ summary: "done" })).toBe("done");
    expect(resultText({ n: 1 })).toBe('{\n  "n": 1\n}');
});

describe("machineRunRows", () => {
    it("keeps the session id and summary, drops entries without a session and repeats", () => {
        const base = { intent: "review", status: "running" as const, startedAtMs: 1 };
        const rows = machineRunRows([
            { ...base, runId: "a", happySessionId: "s1", summary: " done " },
            { ...base, runId: "a", happySessionId: "s1" },
            { ...base, runId: "b", happySessionId: "", startedAtMs: 5 },
        ]);
        expect(rows.map((r) => [r.id, r.sessionId, r.summary])).toEqual([["a", "s1", "done"]]);
    });
});
