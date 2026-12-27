import { describe, expect, it } from "vitest";

import {
    draftOf,
    guidanceEnabled,
    guidanceMaxChars,
    guidanceRules,
    ruleFromDraft,
    spawnAllowed,
    SPAWN_POLICY_KEYS,
    withGuidanceMaxChars,
    withRuleDeleted,
    withRuleSaved,
    withSpawnAllowed,
} from "./subAgentSettingsModel";

describe("guidance switch and budget", () => {
    it("is on unless switched off", () => {
        expect(guidanceEnabled({})).toBe(true);
        expect(guidanceEnabled({ executionRunsGuidanceEnabled: false })).toBe(false);
    });

    it("clamps the budget and resets junk to the default", () => {
        expect(guidanceMaxChars({})).toBe(4000);
        expect(guidanceMaxChars({ executionRunsGuidanceMaxChars: 10 })).toBe(200);
        expect(withGuidanceMaxChars({}, "12,000").executionRunsGuidanceMaxChars).toBe(12000);
        expect(withGuidanceMaxChars({}, "999999").executionRunsGuidanceMaxChars).toBe(50000);
        expect(withGuidanceMaxChars({}, "abc").executionRunsGuidanceMaxChars).toBe(4000);
    });
});

describe("guidance rules", () => {
    it("drops entries without an id or a description", () => {
        const s = { executionRunsGuidanceEntries: [{ id: "a", description: "x" }, { id: "", description: "y" }, { id: "b", description: " " }, "junk"] };
        expect(guidanceRules(s).map((r) => r.id)).toEqual(["a"]);
    });

    it("adds, replaces in place and deletes", () => {
        let s = withRuleSaved({}, { id: "a", description: "one" });
        s = withRuleSaved(s, { id: "b", description: "two" });
        s = withRuleSaved(s, { id: "a", description: "uno" });
        expect(guidanceRules(s).map((r) => r.description)).toEqual(["uno", "two"]);
        expect(guidanceRules(withRuleDeleted(s, "a")).map((r) => r.id)).toEqual(["b"]);
    });

    it("round-trips through the dialog, leaving empty fields out", () => {
        const draft = { ...draftOf(null), description: " Review risky diffs ", intent: "review" as const, agentId: "codex", examples: "a\n\n b " };
        expect(ruleFromDraft("r1", draft, null)).toEqual({
            id: "r1",
            description: "Review risky diffs",
            suggestedIntent: "review",
            suggestedBackendTarget: { kind: "builtInAgent", agentId: "codex" },
            exampleToolCalls: ["a", "b"],
        });
        const off = ruleFromDraft("r1", { ...draft, enabled: false, title: "T" }, null);
        expect(off).toMatchObject({ enabled: false, title: "T" });
        expect(draftOf(off)).toMatchObject({ enabled: false, title: "T", intent: "review", agentId: "codex", examples: "a\nb" });
    });

    it("keeps a configured backend target unless an agent is picked", () => {
        const prev = { id: "r", description: "d", suggestedBackendTarget: { kind: "configuredAcpBackend", backendId: "x" } };
        expect(ruleFromDraft("r", draftOf(prev), prev).suggestedBackendTarget).toEqual(prev.suggestedBackendTarget);
        expect(ruleFromDraft("r", { ...draftOf(prev), agentId: "claude" }, prev).suggestedBackendTarget).toEqual({ kind: "builtInAgent", agentId: "claude" });
    });
});

describe("spawn policy", () => {
    it("allows everything by default and writes the whole record", () => {
        expect(SPAWN_POLICY_KEYS.every((k) => spawnAllowed({}, k))).toBe(true);
        const s = withSpawnAllowed({}, "allowCrossMachine", false);
        const policy = s.sessionAgentSpawnPolicyV1 as Record<string, unknown>;
        expect(policy.v).toBe(1);
        expect(Object.keys(policy)).toHaveLength(SPAWN_POLICY_KEYS.length + 1);
        expect(spawnAllowed(s, "allowCrossMachine")).toBe(false);
        expect(spawnAllowed(withSpawnAllowed(s, "allowModelOverride", false), "allowCrossMachine")).toBe(false);
    });
});
