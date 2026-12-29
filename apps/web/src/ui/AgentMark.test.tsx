import { describe, expect, it } from "vitest";

import { AGENT_MARKS } from "./agentMarks";
import { agentMarkId } from "./AgentMark";

describe("agentMarkId", () => {
    it("maps flavors to marks", () => {
        expect(agentMarkId("claude")).toBe("claude");
        expect(agentMarkId("codex")).toBe("codex");
        expect(agentMarkId("antigravity")).toBe("agy");
        expect(agentMarkId("agy")).toBe("agy");
        expect(agentMarkId("opencode:acp")).toBe("opencode");
    });

    it("has no mark for unknown or missing flavors", () => {
        expect(agentMarkId("mystery")).toBeNull();
        expect(agentMarkId(undefined)).toBeNull();
        expect(agentMarkId("")).toBeNull();
    });
});

it("keeps source comments out of the monochrome SVG marks", () => {
    for (const mark of Object.values(AGENT_MARKS)) expect(mark.svg).toMatch(/^</);
});
