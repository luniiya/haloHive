import { describe, expect, it } from "vitest";

import { agentMood, showsConversation } from "./agentCardModel";

describe("agent card", () => {
    it("reads the mood from the agent and its session", () => {
        const at = { sessionId: "s" };
        expect(agentMood(at, { working: true, needsYou: true })).toBe("needsYou");
        expect(agentMood(at, { working: true, needsYou: false })).toBe("working");
        expect(agentMood(at, { working: false, needsYou: false })).toBe("idle");
        expect(agentMood(at, { working: false, needsYou: false }, true)).toBe("asleep");
        expect(agentMood(at, { working: true, needsYou: false }, true)).toBe("working");
        expect(agentMood({ sessionId: null }, { working: true, needsYou: false })).toBe("resting");
    });

    it("shows the conversation only for a busy agent on a wide screen", () => {
        expect(showsConversation("working", false)).toBe(true);
        expect(showsConversation("idle", false)).toBe(false);
        expect(showsConversation("working", true)).toBe(false);
    });
});
