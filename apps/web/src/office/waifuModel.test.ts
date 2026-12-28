import { expect, it } from "vitest";
import { assignAgents, IDLE_LEAVE_MS, parseAgents } from "./agentsModel";
import { resolveChibiFlavor } from "./chibis";
import { stayOf } from "./stayModel";
import { isMythicWaifu, waifuFamily } from "./waifuModel";

it.each([
    ["deepseek", "deepseek"], ["zhipu/glm-4", "glm"], ["qwen3", "qwen"],
    ["xai", "grok"], ["llama-4", "meta"], ["moonshot", "kimi"], ["minimax", "minimax"],
])("always dresses %s on OpenCode and direct sessions", (model, family) => {
    expect(resolveChibiFlavor("opencode", model)).toBe(family);
    expect(resolveChibiFlavor(model, null)).toBe(family);
    expect(waifuFamily(family, "ordinary")).toBe(family);
    expect(isMythicWaifu(family, "ordinary")).toBe(false);
});

it("rolls once per identity across the three shiny families", () => {
    for (const look of ["claude", "codex", "gpt", "gemini"]) {
        expect(isMythicWaifu(look, "opencode-45")).toBe(true);
        expect(isMythicWaifu(look, "opencode-1")).toBe(false);
    }
    expect(waifuFamily("other", "opencode-45")).toBeUndefined();
});

it("restores the shiny countdown and leaves at exactly 48 hours", () => {
    const pool = parseAgents(JSON.stringify([{ id: "claude-152", harness: "claude", sessionId: "s", lastWorkedAt: 0 }]));
    const rested = assignAgents(pool, [], [], 1);
    expect(rested[0]?.isMythicWaifu).toBe(true);
    expect(stayOf(rested[0]!, undefined, false, 1)).toEqual({ kind: "resting", ms: 2 * IDLE_LEAVE_MS });
    expect(assignAgents(rested, [], [], 2 * IDLE_LEAVE_MS)).toHaveLength(1);
    expect(assignAgents(rested, [], [], 2 * IDLE_LEAVE_MS + 1)).toHaveLength(0);
});
