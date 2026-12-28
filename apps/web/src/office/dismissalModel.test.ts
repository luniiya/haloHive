import { expect, it } from "vitest";
import { toOfficeSessions } from "./agentsModel";
import { dismissalKey, parseDismissals, remainingDismissals } from "./dismissalModel";

it("keeps a dismissed session hidden through reloads until it has newer live activity", () => {
    const resting = { id: "codex-1", harness: "codex", sessionId: null, lastSessionId: "s", seatId: null, lastWorkedAt: 1 };
    const saved = parseDismissals(JSON.stringify([[dismissalKey(resting), 100]]));
    const poll = (quietSince: number, status: "offline" | "working") => remainingDismissals(saved,
        toOfficeSessions([{ id: "s", status, quietSince, harness: "codex", project: null, title: "", archived: false }]));
    expect(poll(100, "working").has("s")).toBe(true);
    expect(poll(101, "offline").has("s")).toBe(true);
    expect(poll(101, "working").has("s")).toBe(false);
    expect(dismissalKey({ ...resting, sessionId: "new" })).toBe("new");
});

it("ignores damaged dismissal data", () => {
    expect(parseDismissals("{")).toEqual(new Map());
    expect(parseDismissals('[null,["s","bad"]]')).toEqual(new Map());
});
