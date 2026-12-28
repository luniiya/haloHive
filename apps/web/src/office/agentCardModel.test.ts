import { describe, expect, it } from "vitest";

import { en } from "@/i18n/en";
import { stayText } from "./stayModel";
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

describe("agent card departure", () => {
    it.each([
        [23 * 3600 + 18 * 60, "23h 18m"],
        [4 * 3600 + 5 * 60, "4h 05m"],
        [3600, "1h 00m"],
        [45 * 60, "45m"],
        [192, "3m 12s"],
        [30, "30s"],
        [0.1, "1s"],
    ] as const)("formats %s seconds", (seconds, expected) => {
        expect(stayText({ kind: "resting", ms: seconds * 1000 }, (key) => en[key])).toBe(`Leaves in ${expected}`);
    });

    it("shows a status instead of a countdown for active and departing agents", () => {
        expect(stayText({ kind: "active" }, (key) => en[key])).toBe("Staying while active");
        expect(stayText({ kind: "leaving" }, (key) => en[key])).toBe("Leaving now…");
    });
});
