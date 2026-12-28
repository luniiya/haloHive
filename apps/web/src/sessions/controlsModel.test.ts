import { describe, expect, it } from "vitest";

import { messageMeta, parseMeta, readControls, withAgentMode, withConfigOption, withModel, withPermissionMode } from "./controlsModel";

const models = (updatedAt: number, currentModelId = "opus") => ({
    v: 1,
    provider: "claude",
    updatedAt,
    currentModelId,
    availableModels: [{ id: "default", name: "Default" }, { id: "opus", name: "Opus", description: "big" }, { bad: 1 }],
});

describe("readControls", () => {
    it("reads mode and models, defaulting what is missing or unknown", () => {
        expect(readControls({})).toEqual({ permissionMode: "default", models: [], modelId: null, pendingModel: null, agentModes: [], agentModeId: null, configOptions: [] });
        expect(readControls({ permissionMode: "nonsense" }).permissionMode).toBe("default");
        const c = readControls({ permissionMode: "safe-yolo", sessionModelsV1: models(10) });
        expect(c.permissionMode).toBe("safe-yolo");
        expect(c.models).toEqual([{ id: "default", name: "Default" }, { id: "opus", name: "Opus", description: "big" }]);
        expect(c).toMatchObject({ modelId: "opus", pendingModel: null });
    });

    it("prefers the newer of the two model-state keys", () => {
        const c = readControls({ acpSessionModelsV1: models(5, "old"), sessionModelsV1: models(9, "new") });
        expect(c.modelId).toBe("new");
    });

    it("a pick is pending until the agent reports a newer state", () => {
        const picked = withModel({ sessionModelsV1: models(10) }, "default", 20);
        expect(readControls(picked)).toMatchObject({ modelId: "default", pendingModel: "default" });
        const applied = { ...picked, sessionModelsV1: models(30, "default") };
        expect(readControls(applied)).toMatchObject({ modelId: "default", pendingModel: null });
    });
});

describe("writes", () => {
    it("timestamps never go backwards", () => {
        const m = withPermissionMode({ permissionMode: "default", permissionModeUpdatedAt: 100 }, "plan", 50);
        expect(m).toMatchObject({ permissionMode: "plan", permissionModeUpdatedAt: 101 });
        expect(withModel(withModel({}, "a", 5), "b", 1).modelOverrideV1).toEqual({ v: 1, updatedAt: 6, modelId: "b" });
    });
});

describe("messageMeta", () => {
    it("carries the session's mode, and the model only while pending", () => {
        const base = { sessionModelsV1: models(10), permissionMode: "safe-yolo" };
        expect(messageMeta(readControls(base))).toEqual({ sentFrom: "web", source: "ui", permissionMode: "safe-yolo" });
        expect(messageMeta(readControls(withModel(base, "opus-2", 20)))).toMatchObject({ model: "opus-2" });
        expect(messageMeta(readControls(withModel(base, "default", 20)))).toMatchObject({ model: null });
    });
});

it("parseMeta tolerates garbage", () => {
    expect(parseMeta(null)).toEqual({});
    expect(parseMeta("[1]")).toEqual({});
    expect(parseMeta('{"a":1}')).toEqual({ a: 1 });
});

describe("agent modes", () => {
    const modes = { v: 1, provider: "opencode", updatedAt: 100, currentModeId: "build", availableModes: [{ id: "build", name: "Build" }, { id: "plan", name: "Plan", description: "Read only" }] };
    it("lists the reported modes and the running one", () => {
        const c = readControls({ sessionModesV1: modes });
        expect(c.agentModes.map((m) => m.id)).toEqual(["build", "plan"]);
        expect(c.agentModeId).toBe("build");
    });
    it("has none when the agent reports none", () => {
        expect(readControls({}).agentModes).toEqual([]);
        expect(readControls({}).agentModeId).toBeNull();
    });
    it("a newer override wins, an older one doesn't", () => {
        expect(readControls({ sessionModesV1: modes, sessionModeOverrideV1: { v: 1, updatedAt: 200, modeId: "plan" } }).agentModeId).toBe("plan");
        expect(readControls({ sessionModesV1: modes, acpSessionModeOverrideV1: { v: 1, updatedAt: 50, modeId: "plan" } }).agentModeId).toBe("build");
    });
    it("withAgentMode writes the override with a forward timestamp", () => {
        const next = withAgentMode({ acpSessionModeOverrideV1: { v: 1, updatedAt: 500, modeId: "x" } }, "plan", 10);
        expect(next.sessionModeOverrideV1).toEqual({ v: 1, updatedAt: 501, modeId: "plan" });
    });
});

describe("config options (effort, speed)", () => {
    const effortOpt = {
        id: "reasoning_effort",
        name: "Thinking",
        type: "select",
        currentValue: "medium",
        options: [
            { value: "low", name: "Low" },
            { value: "medium", name: "Medium" },
            { value: "high", name: "High", description: "Deeper reasoning" },
        ],
    };
    const speedOpt = {
        id: "speed",
        name: "Speed",
        type: "select",
        currentValue: "standard",
        options: [
            { value: "standard", name: "Standard" },
            { value: "fast", name: "Fast" },
        ],
    };
    const withModelOptions = {
        sessionModelsV1: {
            v: 1,
            provider: "claude",
            updatedAt: 100,
            currentModelId: "opus",
            availableModels: [{ id: "opus", name: "Opus", modelOptions: [speedOpt, effortOpt] }],
        },
    };

    it("reads per-model options with reasoning_effort first", () => {
        const c = readControls(withModelOptions);
        expect(c.configOptions.map((o) => [o.id, o.value, o.pending])).toEqual([
            ["reasoning_effort", "medium", false],
            ["speed", "standard", false],
        ]);
    });

    it("reads session-level config options (ACP backends)", () => {
        const c = readControls({ sessionConfigOptionsV1: { v: 1, provider: "agy", updatedAt: 100, configOptions: [effortOpt] } });
        expect(c.configOptions).toHaveLength(1);
        expect(c.configOptions[0]).toMatchObject({ id: "reasoning_effort", value: "medium", pending: false });
    });

    it("applies a newer override, forwards pending reasoningEffort in messageMeta, and preserves other overrides", () => {
        const m1 = withConfigOption(withModelOptions, "reasoning_effort", "high", 200);
        expect(m1.sessionConfigOptionOverridesV1).toEqual(m1.acpConfigOptionOverridesV1);
        const c1 = readControls(m1);
        expect(c1.configOptions[0]).toMatchObject({ id: "reasoning_effort", value: "high", pending: true });
        expect(messageMeta(c1)).toMatchObject({ reasoningEffort: "high" });

        const m2 = withConfigOption(m1, "speed", "fast", 150);
        const c2 = readControls(m2);
        expect(c2.configOptions.map((o) => [o.id, o.value])).toEqual([
            ["reasoning_effort", "high"],
            ["speed", "fast"],
        ]);
    });

    it("hides ACP model and mode config options when dedicated model/mode pickers exist", () => {
        const agyMeta = {
            sessionModelsV1: {
                v: 1,
                provider: "agy",
                updatedAt: 100,
                currentModelId: "gemini-4-neon",
                availableModels: [{ id: "gemini-4-neon", name: "Gemini 4 Neon" }],
            },
            sessionModesV1: {
                v: 1,
                provider: "agy",
                updatedAt: 100,
                currentModeId: "auto",
                availableModes: [
                    { id: "default", name: "Default" },
                    { id: "auto", name: "Auto" },
                ],
            },
            sessionConfigOptionsV1: {
                v: 1,
                provider: "agy",
                updatedAt: 100,
                configOptions: [
                    { id: "model", name: "Model", category: "model", type: "select", currentValue: "gemini-4-neon", options: [{ value: "gemini-4-neon", name: "Gemini 4 Neon" }] },
                    { id: "thought_level", name: "Thinking Level", category: "thought_level", type: "select", currentValue: "high", options: [{ value: "medium", name: "Medium" }, { value: "high", name: "High" }] },
                    { id: "mode", name: "Mode", category: "mode", type: "select", currentValue: "auto", options: [{ value: "default", name: "Default" }, { value: "auto", name: "Auto" }] },
                ],
            },
        };
        const c = readControls(agyMeta);
        expect(c.models.map((m) => m.id)).toEqual(["gemini-4-neon"]);
        expect(c.agentModes.map((m) => m.id)).toEqual(["default", "auto"]);
        expect(c.configOptions.map((o) => o.id)).toEqual(["thought_level"]);
    });
});

it("keeps Build/Plan and model changes pending when the daemon clock is ahead", () => {
    const meta = { sessionModelsV1: models(200), sessionModesV1: { updatedAt: 100, currentModeId: "build", availableModes: [{ id: "plan", name: "Plan" }] } };
    const controls = readControls(withAgentMode(withModel(meta, "opencode/flash-free", 10), "plan", 10));
    expect(controls.agentModeId).toBe("plan");
    expect(messageMeta(controls).model).toBe("opencode/flash-free");
});
