import { describe, expect, it } from "vitest";

import {
    backendEnabled,
    claudeMessageExtras,
    cliSource,
    enabledAgents,
    fieldValue,
    hasProviderOptions,
    PROVIDER_SECTIONS,
    spawnExtras,
    validJsonObject,
    withBackendEnabled,
    withCliSource,
    withField,
    type ProviderField,
} from "./providerSettingsModel";

const fieldOf = (agent: string, key: string) => PROVIDER_SECTIONS[agent]!.flatMap((s) => s.fields).find((f) => f.key === key)!;

describe("agent on/off", () => {
    it("is on unless switched off, and switching on removes the entry", () => {
        expect(backendEnabled({}, "codex")).toBe(true);
        const off = withBackendEnabled({ backendEnabledByTargetKey: { "agent:claude": false } }, "codex", false);
        expect(off.backendEnabledByTargetKey).toEqual({ "agent:claude": false, "agent:codex": false });
        expect(backendEnabled(off, "codex")).toBe(false);
        expect(withBackendEnabled(off, "codex", true).backendEnabledByTargetKey).toEqual({ "agent:claude": false });
    });
});

describe("CLI source", () => {
    it("reads the target-key map, falls back to the legacy map, and ignores junk", () => {
        expect(cliSource({}, "claude")).toBe("auto");
        expect(cliSource({ backendCliSourcePreferenceByTargetKey: { "agent:claude": "managed-first" } }, "claude")).toBe("managed-first");
        expect(cliSource({ backendCliSourcePreferenceById: { claude: "system-first" } }, "claude")).toBe("system-first");
        expect(cliSource({ backendCliSourcePreferenceByTargetKey: { "agent:claude": "bogus" } }, "claude")).toBe("auto");
    });

    it("writes the target-key map; auto removes the entry", () => {
        const s = withCliSource({}, "codex", "system-first");
        expect(s.backendCliSourcePreferenceByTargetKey).toEqual({ "agent:codex": "system-first" });
        expect(withCliSource(s, "codex", "auto").backendCliSourcePreferenceByTargetKey).toEqual({});
    });
});

describe("provider fields", () => {
    it("lists options only for agents that have some", () => {
        expect(hasProviderOptions("claude")).toBe(true);
        expect(hasProviderOptions("codex")).toBe(true);
        expect(hasProviderOptions("gemini")).toBe(false);
    });

    it("falls back to the default for missing or invalid values", () => {
        expect(fieldValue({}, fieldOf("codex", "codexBackendMode"))).toBe("appServer");
        expect(fieldValue({ codexBackendMode: "x" }, fieldOf("codex", "codexBackendMode"))).toBe("appServer");
        expect(fieldValue({ claudeRemoteIdleReclaimTimeoutMinutes: 0 }, fieldOf("claude", "claudeRemoteIdleReclaimTimeoutMinutes"))).toBe(30);
        expect(fieldValue({ claudeRemoteIdleReclaimTimeoutMinutes: 1.5 }, fieldOf("claude", "claudeRemoteIdleReclaimTimeoutMinutes"))).toBe(30);
        expect(fieldValue({ claudeRemoteSettingSourcesV2: ["local", "zzz", "user"] }, fieldOf("claude", "claudeRemoteSettingSourcesV2"))).toEqual(["user", "local"]);
    });

    it("writes numbers only in range and text trimmed", () => {
        const minutes = fieldOf("claude", "claudeRemoteIdleReclaimTimeoutMinutes");
        expect(withField({}, minutes, "45").claudeRemoteIdleReclaimTimeoutMinutes).toBe(45);
        expect(withField({}, minutes, "-3").claudeRemoteIdleReclaimTimeoutMinutes).toBe(30);
        const tokens = fieldOf("claude", "claudeRemoteMaxThinkingTokens");
        expect(withField({}, tokens, "").claudeRemoteMaxThinkingTokens).toBeNull();
        expect(withField({}, fieldOf("opencode", "opencodeServerBaseUrl"), "  http://x  ").opencodeServerBaseUrl).toBe("http://x");
    });

    it("accepts only a JSON object (or nothing) for advanced options", () => {
        expect(validJsonObject("")).toBe(true);
        expect(validJsonObject('{"a":1}')).toBe(true);
        expect(validJsonObject("[1]")).toBe(false);
        expect(validJsonObject("{oops")).toBe(false);
        const f = fieldOf("claude", "claudeRemoteAdvancedOptionsJson") as Extract<ProviderField, { kind: "text" }>;
        expect(fieldValue({ claudeRemoteAdvancedOptionsJson: ' { "a" : 1 } ' }, f)).toBe('{"a":1}');
        expect(fieldValue({ claudeRemoteAdvancedOptionsJson: "nope" }, f)).toBe("");
    });
});

describe("claudeMessageExtras", () => {
    it("sends every Claude option with its default, plus the legacy settings sources", () => {
        const out = claudeMessageExtras({});
        expect(out).toMatchObject({
            claudeRemoteAgentSdkEnabled: true,
            claudeRemoteSettingSourcesV2: ["user", "project", "local"],
            claudeRemoteIdleReclaimTimeoutMinutes: 30,
            claudeUnifiedTerminalQuestionResponseLocation: "app_and_terminal",
            claudeRemoteMaxThinkingTokens: null,
        });
        expect(out).not.toHaveProperty("claudeDynamicModelProbeEnabled");
        expect(out).not.toHaveProperty("claudeRemoteSettingSources");
    });

    it("answers in the terminal by default when the app bridge is off", () => {
        const out = claudeMessageExtras({ claudeLocalPermissionBridgeEnabled: false, claudeUnifiedTerminalPermissionResponseLocation: "app_only" });
        expect(out.claudeUnifiedTerminalQuestionResponseLocation).toBe("terminal_only");
        expect(out.claudeUnifiedTerminalPermissionResponseLocation).toBe("app_only");
    });

    it("maps settings sources to the legacy value when one exists", () => {
        expect(claudeMessageExtras({ claudeRemoteSettingSourcesV2: [] }).claudeRemoteSettingSources).toBe("none");
        expect(claudeMessageExtras({ claudeRemoteSettingSourcesV2: ["project", "user"] }).claudeRemoteSettingSources).toBe("user_project");
    });
});

describe("spawnExtras", () => {
    it("gives Codex its backend mode and nothing for the others", () => {
        expect(spawnExtras({}, "codex")).toEqual({ codexBackendMode: "appServer" });
        expect(spawnExtras({ codexBackendMode: "acp" }, "codex")).toEqual({ codexBackendMode: "acp" });
        expect(spawnExtras({ codexBackendMode: "acp" }, "claude")).toEqual({});
    });
});

describe("enabledAgents", () => {
    it("drops switched-off agents and keeps the order", () => {
        const s = withBackendEnabled({}, "codex", false);
        expect(enabledAgents(s, ["claude", "codex", "gemini"])).toEqual(["claude", "gemini"]);
    });
});
