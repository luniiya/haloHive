import { describe, expect, it } from "vitest";

import { IDLE_LEAVE_MS, type Agent } from "./agentsModel";
import { stayOf } from "./stayModel";

const agent: Agent = { id: "a", harness: "codex", sessionId: "s", lastSessionId: "s", seatId: null, lastWorkedAt: 100 };

describe("stayOf", () => {
    it("never counts down while a session is open", () => {
        expect(stayOf(agent, undefined, false, 2 * IDLE_LEAVE_MS)).toEqual({ kind: "open" });
        expect(stayOf(agent, { working: true, needsYou: false }, false, 0)).toEqual({ kind: "active" });
        expect(stayOf(agent, { working: false, needsYou: true }, false, 0)).toEqual({ kind: "active" });
    });

    it("counts down to the saved deadline unless already walking out", () => {
        const idle = { ...agent, sessionId: null };
        expect(stayOf(idle, undefined, false, IDLE_LEAVE_MS)).toEqual({ kind: "resting", ms: 100 });
        expect(stayOf(idle, undefined, false, IDLE_LEAVE_MS + 100)).toEqual({ kind: "leaving" });
        expect(stayOf(idle, undefined, true, 101)).toEqual({ kind: "leaving" });
    });
});
