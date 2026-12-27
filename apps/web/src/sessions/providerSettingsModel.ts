import type { AccountSettings } from "@/api/settings";

/**
 * Per-agent ("AI backend") settings. Keys and defaults match `packages/agents` provider
 * definitions, which the CLI reads: from account settings, from the message meta (Claude) or
 * from the spawn request (Codex). Cursor options are machine-local CLI flags, so the web has none.
 */

type Obj = Record<string, unknown>;
const objOf = (v: unknown): Obj => (v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : {});

const targetKey = (agentId: string) => `agent:${agentId}`;

// --- on/off per agent (the CLI refuses to start or resume a disabled one) ---

const ENABLED_KEY = "backendEnabledByTargetKey";
export const backendEnabled = (s: AccountSettings, agentId: string) => objOf(s[ENABLED_KEY])[targetKey(agentId)] !== false;
export function withBackendEnabled(s: AccountSettings, agentId: string, on: boolean): AccountSettings {
    const next = { ...objOf(s[ENABLED_KEY]) };
    if (on) delete next[targetKey(agentId)];
    else next[targetKey(agentId)] = false;
    return { ...s, [ENABLED_KEY]: next };
}

// --- which install of the agent CLI to run: the machine's own, or the one haloHive manages ---

export const CLI_SOURCES = ["auto", "system-first", "managed-first"] as const;
export type CliSource = (typeof CLI_SOURCES)[number];
const SOURCE_KEY = "backendCliSourcePreferenceByTargetKey";
const LEGACY_SOURCE_KEY = "backendCliSourcePreferenceById";
const sourceMap = (s: AccountSettings) => objOf(s[SOURCE_KEY] ?? s[LEGACY_SOURCE_KEY]);
export function cliSource(s: AccountSettings, agentId: string): CliSource {
    const v = sourceMap(s)[targetKey(agentId)] ?? objOf(s[LEGACY_SOURCE_KEY])[agentId];
    return v === "system-first" || v === "managed-first" ? v : "auto";
}
export function withCliSource(s: AccountSettings, agentId: string, v: CliSource): AccountSettings {
    const next = { ...sourceMap(s) };
    if (v === "auto") delete next[targetKey(agentId)];
    else next[targetKey(agentId)] = v;
    return { ...s, [SOURCE_KEY]: next };
}

// --- provider option fields ---

export type ProviderField =
    | { key: string; kind: "bool"; default: boolean }
    | { key: string; kind: "enum"; default: string; options: readonly string[] }
    | { key: string; kind: "multi"; default: readonly string[]; options: readonly string[] }
    | { key: string; kind: "number"; default: number | null; min: number; max: number }
    | { key: string; kind: "text"; default: string; maxLength: number; json?: boolean };

export type ProviderSection = { id: string; fields: readonly ProviderField[] };

const bool = (key: string, d: boolean): ProviderField => ({ key, kind: "bool", default: d });
const choice = (key: string, options: readonly string[], d = options[0]!): ProviderField => ({ key, kind: "enum", default: d, options });

const RESPONSE_LOCATIONS = ["app_and_terminal", "app_only", "terminal_only"] as const;
const MAX_JSON = 16_384;
const MAX_TIMER_MINUTES = Math.floor(2_147_483_647 / 60_000);

/** Sections shown on each agent's options page. Agents not listed have no options. */
export const PROVIDER_SECTIONS: Readonly<Record<string, readonly ProviderSection[]>> = {
    claude: [
        {
            id: "runtime",
            fields: [
                bool("claudeRemoteAgentSdkEnabled", true),
                { key: "claudeRemoteSettingSourcesV2", kind: "multi", default: ["user", "project", "local"], options: ["user", "project", "local"] },
                bool("claudeCodeIncludeInNativeHistory", false),
                bool("claudeRemoteDisableTodos", false),
                bool("claudeRemoteEnableFileCheckpointing", false),
                { key: "claudeRemoteMaxThinkingTokens", kind: "number", default: null, min: 1, max: 10_000_000 },
                bool("claudeCodeExperimentalAgentTeamsEnabled", false),
            ],
        },
        {
            id: "idle",
            fields: [bool("claudeRemoteIdleReclaimEnabled", false), { key: "claudeRemoteIdleReclaimTimeoutMinutes", kind: "number", default: 30, min: 1, max: MAX_TIMER_MINUTES }],
        },
        {
            id: "permissions",
            fields: [
                bool("claudeLocalPermissionBridgeEnabled", true),
                bool("claudeLocalPermissionBridgeWaitIndefinitely", true),
                { key: "claudeLocalPermissionBridgeTimeoutSeconds", kind: "number", default: 600, min: 1, max: 86_400 },
            ],
        },
        {
            id: "terminal",
            fields: [
                bool("claudeUnifiedTerminalEnabled", false),
                choice("claudeUnifiedTerminalHost", ["auto", "tmux", "zellij", "herdr"]),
                choice("claudeUnifiedTerminalResumeChoice", ["ask_every_time", "resume_from_summary", "resume_full_session"]),
                choice("claudeUnifiedTerminalQuestionResponseLocation", RESPONSE_LOCATIONS),
                choice("claudeUnifiedTerminalPermissionResponseLocation", RESPONSE_LOCATIONS),
                choice("claudeUnifiedTerminalWorkspaceTrust", ["ask_every_time", "always_trust_halohive_workspaces", "always_reject_halohive_workspaces"]),
            ],
        },
        {
            id: "debug",
            fields: [
                bool("claudeRemoteStrictMcpServerConfig", false),
                bool("claudeRemoteDebugEnabled", false),
                bool("claudeRemoteVerboseEnabled", false),
                { key: "claudeRemoteDebugCategories", kind: "multi", default: [], options: ["api", "mcp", "hooks", "file", "1p"] },
                { key: "claudeRemoteAdvancedOptionsJson", kind: "text", default: "", maxLength: MAX_JSON, json: true },
            ],
        },
    ],
    codex: [
        {
            id: "codex",
            fields: [choice("codexBackendMode", ["appServer", "acp", "mcp"]), choice("codexReasoningSummaries", ["default", "enabled", "disabled"])],
        },
    ],
    opencode: [
        {
            id: "opencode",
            fields: [
                choice("opencodeCliGeneration", ["auto", "stable", "v2"]),
                choice("opencodeBackendMode", ["server", "acp"]),
                { key: "opencodeServerBaseUrl", kind: "text", default: "", maxLength: 2048 },
            ],
        },
    ],
};

export const hasProviderOptions = (agentId: string) => (PROVIDER_SECTIONS[agentId]?.length ?? 0) > 0;

/** An empty string or a JSON object (what the CLI accepts for advanced options). */
export function validJsonObject(raw: string): boolean {
    const text = raw.trim();
    if (!text) return true;
    if (text.length > MAX_JSON) return false;
    try {
        const v = JSON.parse(text) as unknown;
        return !!v && typeof v === "object" && !Array.isArray(v);
    } catch {
        return false;
    }
}

/** The stored value, or the field's default when missing or invalid. */
export function fieldValue(s: AccountSettings, f: ProviderField): unknown {
    const v = s[f.key];
    switch (f.kind) {
        case "bool":
            return typeof v === "boolean" ? v : f.default;
        case "enum":
            return typeof v === "string" && f.options.includes(v) ? v : f.default;
        case "multi":
            // kept in the definition's order, unknown entries dropped
            return Array.isArray(v) ? f.options.filter((o) => v.includes(o)) : f.default;
        case "number":
            return typeof v === "number" && Number.isInteger(v) && v >= f.min && v <= f.max ? v : f.default;
        case "text": {
            if (typeof v !== "string") return f.default;
            if (!f.json) return v.trim();
            return validJsonObject(v) && v.trim() ? JSON.stringify(JSON.parse(v.trim())) : "";
        }
    }
}

/** Writes a field. Text is trimmed; a number outside its range, or an empty one, clears to the default. */
export function withField(s: AccountSettings, f: ProviderField, value: unknown): AccountSettings {
    if (f.kind === "text") return { ...s, [f.key]: String(value ?? "").trim() };
    if (f.kind === "number") {
        const n = typeof value === "number" ? value : Number(String(value ?? "").trim() || NaN);
        return { ...s, [f.key]: Number.isInteger(n) && n >= f.min && n <= f.max ? n : f.default };
    }
    if (f.kind === "multi") return { ...s, [f.key]: f.options.filter((o) => (value as readonly string[]).includes(o)) };
    return { ...s, [f.key]: value };
}

const field = (agentId: string, key: string) => PROVIDER_SECTIONS[agentId]!.flatMap((sec) => sec.fields).find((f) => f.key === key)!;
const read = (s: AccountSettings, agentId: string, key: string) => fieldValue(s, field(agentId, key));

/** Old two-value form of the settings sources, still read by older CLIs. */
function legacySources(v: readonly string[]): string | null {
    if (v.length === 0) return "none";
    if (v.length === 1 && v[0] === "project") return "project";
    if (v.length === 2 && v[0] === "user" && v[1] === "project") return "user_project";
    return null;
}

/** Claude reads its options from every message's meta (as the old app sent them). */
export function claudeMessageExtras(s: AccountSettings): Obj {
    const out: Obj = {};
    for (const sec of PROVIDER_SECTIONS.claude!) for (const f of sec.fields) out[f.key] = fieldValue(s, f);
    // When unset, where to answer falls back to the terminal only if the app bridge is off.
    const bridgeOff = s.claudeLocalPermissionBridgeEnabled === false;
    for (const key of ["claudeUnifiedTerminalQuestionResponseLocation", "claudeUnifiedTerminalPermissionResponseLocation"]) {
        if (!RESPONSE_LOCATIONS.includes(s[key] as never)) out[key] = bridgeOff ? "terminal_only" : "app_and_terminal";
    }
    const legacy = legacySources(out.claudeRemoteSettingSourcesV2 as string[]);
    if (legacy) out.claudeRemoteSettingSources = legacy;
    return out;
}

/** Extra spawn options for agents that take their settings at start. */
export function spawnExtras(s: AccountSettings, agentId: string): Obj {
    if (agentId === "codex") {
        const mode = read(s, "codex", "codexBackendMode");
        return { codexBackendMode: mode };
    }
    return {};
}

/** The agents in `ids` that are switched on, in the same order. */
export const enabledAgents = (s: AccountSettings, ids: readonly string[]) => ids.filter((id) => backendEnabled(s, id));
