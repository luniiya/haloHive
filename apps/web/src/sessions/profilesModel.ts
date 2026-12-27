import type { AccountSettings } from "@/api/settings";

/**
 * Profiles and saved keys. A profile is a set of environment variables an agent starts with (another
 * provider's endpoint and model, say); a saved key is a secret value a profile's variables can use.
 * All of it lives in account settings, in the shape hh reads (`packages/protocol/src/profiles/`):
 * `profiles[]` (custom profiles), `profileEnabledById` (on/off overrides), `secrets[]` (saved keys) and
 * `secretBindingsByProfileId` (profile -> variable -> key id).
 *
 * The daemon resolves a profile itself only when it resumes a session; on a new session the caller sends
 * the profile's variables with the key values filled in, as the old app did. `${VAR}` and
 * `${VAR:-default}` in values are expanded on the machine from its own environment.
 */

type Obj = Record<string, unknown>;
const objOf = (v: unknown): Obj => (v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : {});
const arr = (v: unknown): Obj[] => (Array.isArray(v) ? v.map(objOf) : []);
const str = (v: unknown) => (typeof v === "string" ? v : "");

export type EnvVar = { name: string; value: string };
export type Requirement = { name: string; kind: "secret" | "config"; required: boolean };
export type Profile = {
    id: string;
    name: string;
    agent: string;
    builtIn: boolean;
    /** Uses the agent's own login on the machine, adds nothing. */
    machineLogin: boolean;
    env: EnvVar[];
    requirements: Requirement[];
    defaultEnabled: boolean;
};

export const ENV_NAME = /^[A-Z_][A-Z0-9_]*$/;

// Copy of DEFAULT_BUILT_IN_BACKEND_PROFILES (packages/protocol/src/providers/*/builtInBackendProfiles.ts),
// trimmed to what the web shows and sends. The protocol package needs zod, which the web does not ship.
const secret = (name: string): Requirement => ({ name, kind: "secret", required: true });
const config = (name: string): Requirement => ({ name, kind: "config", required: true });
const builtIn = (id: string, name: string, agent: string, env: [string, string][], requirements: Requirement[] = []): Profile => ({
    id,
    name,
    agent,
    builtIn: true,
    machineLogin: env.length === 0 && requirements.length === 0,
    env: env.map(([n, value]) => ({ name: n, value })),
    requirements,
    defaultEnabled: true,
});
const anthropicCompatible = (prefix: string, base: string, timeout: string, models: [string, string][], extra: [string, string][] = []): [string, string][] => [
    ["ANTHROPIC_BASE_URL", `\${${prefix}_BASE_URL:-${base}}`],
    ["ANTHROPIC_AUTH_TOKEN", `\${${prefix}_AUTH_TOKEN}`],
    ["API_TIMEOUT_MS", `\${${prefix}_API_TIMEOUT_MS:-${timeout}}`],
    ...extra,
    ...models,
];
const minimax = (prefix: string, base: string): [string, string][] =>
    anthropicCompatible(
        prefix,
        base,
        "600000",
        [
            ["ANTHROPIC_MODEL", `\${${prefix}_MODEL:-MiniMax-M3.1-Flash}`],
            ["ANTHROPIC_DEFAULT_OPUS_MODEL", `\${${prefix}_OPUS_MODEL:-MiniMax-M3.1-Flash}`],
            ["ANTHROPIC_DEFAULT_SONNET_MODEL", `\${${prefix}_SONNET_MODEL:-MiniMax-M3.1-Flash}`],
            ["ANTHROPIC_DEFAULT_HAIKU_MODEL", `\${${prefix}_HAIKU_MODEL:-MiniMax-M3.1-Flash}`],
            ["CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC", `\${${prefix}_CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC:-1}`],
        ],
        [["CLAUDE_CODE_AUTO_COMPACT_WINDOW", `\${${prefix}_AUTO_COMPACT_WINDOW:-1000000}`]],
    );

export const BUILT_IN_PROFILES: readonly Profile[] = [
    builtIn("anthropic", "Anthropic (Default)", "claude", []),
    builtIn(
        "deepseek",
        "DeepSeek (Reasoner)",
        "claude",
        anthropicCompatible("DEEPSEEK", "https://api.deepseek.com/anthropic", "600000", [
            ["ANTHROPIC_MODEL", "${DEEPSEEK_MODEL:-deepseek-reasoner}"],
            ["ANTHROPIC_SMALL_FAST_MODEL", "${DEEPSEEK_SMALL_FAST_MODEL:-deepseek-chat}"],
            ["CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC", "${DEEPSEEK_CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC:-1}"],
        ]),
        [secret("DEEPSEEK_AUTH_TOKEN")],
    ),
    builtIn(
        "zai",
        "Z.AI (GLM-4.6)",
        "claude",
        anthropicCompatible("Z_AI", "https://api.z.ai/api/anthropic", "3000000", [
            ["ANTHROPIC_MODEL", "${Z_AI_MODEL:-GLM-4.6}"],
            ["ANTHROPIC_DEFAULT_OPUS_MODEL", "${Z_AI_OPUS_MODEL:-GLM-4.6}"],
            ["ANTHROPIC_DEFAULT_SONNET_MODEL", "${Z_AI_SONNET_MODEL:-GLM-4.6}"],
            ["ANTHROPIC_DEFAULT_HAIKU_MODEL", "${Z_AI_HAIKU_MODEL:-GLM-4.5-Air}"],
        ]),
        [secret("Z_AI_AUTH_TOKEN")],
    ),
    builtIn("minimax", "MiniMax (M3.1 Flash)", "claude", minimax("MINIMAX", "https://api.minimax.io/anthropic"), [secret("MINIMAX_AUTH_TOKEN")]),
    builtIn("minimax-cn", "MiniMax (M3.1 Flash, CN)", "claude", minimax("MINIMAX_CN", "https://api.minimaxi.com/anthropic"), [secret("MINIMAX_CN_AUTH_TOKEN")]),
    builtIn("codex", "Codex (Default)", "codex", []),
    builtIn(
        "openai",
        "OpenAI (GPT-5)",
        "codex",
        [
            ["OPENAI_BASE_URL", "https://api.openai.com/v1"],
            ["OPENAI_MODEL", "gpt-5-codex-high"],
            ["OPENAI_API_TIMEOUT_MS", "600000"],
            ["OPENAI_SMALL_FAST_MODEL", "gpt-5-codex-low"],
            ["API_TIMEOUT_MS", "600000"],
            ["CODEX_SMALL_FAST_MODEL", "gpt-5-codex-low"],
        ],
        [secret("OPENAI_API_KEY")],
    ),
    builtIn(
        "azure-openai",
        "Azure OpenAI",
        "codex",
        [
            ["AZURE_OPENAI_API_VERSION", "2024-02-15-preview"],
            ["OPENAI_API_TIMEOUT_MS", "600000"],
            ["API_TIMEOUT_MS", "600000"],
        ],
        [secret("AZURE_OPENAI_API_KEY")],
    ),
    builtIn("gemini", "Gemini (Default)", "gemini", []),
    builtIn("gemini-api-key", "Gemini (API key)", "gemini", [], [secret("GEMINI_API_KEY")]),
    builtIn("gemini-vertex", "Gemini (Vertex AI)", "gemini", [["GOOGLE_GENAI_USE_VERTEXAI", "1"]], [config("GOOGLE_CLOUD_PROJECT"), config("GOOGLE_CLOUD_LOCATION")]),
];

const agentOfTarget = (key: unknown) => (typeof key === "string" && key.startsWith("agent:") ? key.slice(6) : "");

function customOf(raw: Obj): Profile | null {
    const id = str(raw.id);
    const name = str(raw.name);
    if (!id || !name) return null;
    const compat = Object.entries(objOf(raw.compatibilityByTargetKey)).find(([, on]) => on === true)?.[0];
    return {
        id,
        name,
        agent: agentOfTarget(raw.defaultBackendTargetKey) || agentOfTarget(compat) || "claude",
        builtIn: false,
        machineLogin: raw.authMode === "machineLogin",
        env: arr(raw.environmentVariables)
            .filter((e) => ENV_NAME.test(str(e.name)) && typeof e.value === "string")
            .map((e) => ({ name: str(e.name), value: str(e.value) })),
        requirements: arr(raw.envVarRequirements)
            .filter((r) => ENV_NAME.test(str(r.name)))
            .map((r) => ({ name: str(r.name), kind: r.kind === "config" ? "config" : "secret", required: r.required !== false })),
        defaultEnabled: raw.defaultEnabled !== false,
    };
}

export const customProfiles = (s: AccountSettings): Profile[] => arr(s.profiles).flatMap((p) => customOf(p) ?? []);
export const allProfiles = (s: AccountSettings): Profile[] => [...BUILT_IN_PROFILES, ...customProfiles(s)];

export function profileEnabled(s: AccountSettings, p: Profile): boolean {
    const override = objOf(s.profileEnabledById)[p.id];
    return typeof override === "boolean" ? override : p.defaultEnabled;
}

/** Stores only what differs from the profile's default, like the old app. */
export function withProfileEnabled(s: AccountSettings, p: Profile, on: boolean): AccountSettings {
    const next = { ...objOf(s.profileEnabledById) };
    if (on === p.defaultEnabled) delete next[p.id];
    else next[p.id] = on;
    return { ...s, profileEnabledById: next };
}

/** The profiles offered for an agent when starting a session: switched on, made for that agent. */
export const profileChoices = (s: AccountSettings, agent: string) => allProfiles(s).filter((p) => p.agent === agent && profileEnabled(s, p));

/** What the profile form edits. `env` is `NAME=value` per line; `keys` the variables filled from saved keys. */
export type ProfileDraft = { name: string; agent: string; env: string; keys: string };

export const draftOf = (p: Profile | null, agent = "claude"): ProfileDraft => ({
    name: p ? (p.builtIn ? `${p.name} copy` : p.name) : "",
    agent: p?.agent ?? agent,
    env: (p?.env ?? []).map((e) => `${e.name}=${e.value}`).join("\n"),
    keys: (p?.requirements ?? [])
        .filter((r) => r.kind === "secret")
        .map((r) => r.name)
        .join(" "),
});

export type DraftProblem = "name" | "envLine" | "envName" | "keyName";

/** Parses the form; `problem` names the first thing wrong. */
export function parseDraft(d: ProfileDraft): { env: EnvVar[]; keys: string[]; problem: DraftProblem | null; line?: string } {
    const env: EnvVar[] = [];
    if (!d.name.trim() || d.name.trim().length > 100) return { env, keys: [], problem: "name" };
    for (const raw of d.env.split("\n")) {
        const line = raw.trim();
        if (!line || line.startsWith("#")) continue;
        const eq = line.indexOf("=");
        if (eq <= 0) return { env, keys: [], problem: "envLine", line };
        const name = line.slice(0, eq).trim();
        if (!ENV_NAME.test(name)) return { env, keys: [], problem: "envName", line };
        const i = env.findIndex((e) => e.name === name);
        const item = { name, value: line.slice(eq + 1) };
        if (i >= 0) env[i] = item;
        else env.push(item);
    }
    const keys = [...new Set(d.keys.split(/[\s,]+/).filter(Boolean))];
    const bad = keys.find((k) => !ENV_NAME.test(k));
    if (bad) return { env, keys, problem: "keyName", line: bad };
    return { env, keys, problem: null };
}

/** Adds or replaces a custom profile, keeping fields this page does not edit. */
export function withProfileSaved(s: AccountSettings, id: string, d: ProfileDraft, now: number): AccountSettings {
    const { env, keys, problem } = parseDraft(d);
    if (problem) return s;
    const list = arr(s.profiles);
    const prev = list.find((p) => p.id === id);
    const target = `agent:${d.agent}`;
    // config requirements are not edited here, so they are kept
    const configReqs = arr(prev?.envVarRequirements).filter((r) => r.kind === "config");
    const next: Obj = {
        ...prev,
        id,
        name: d.name.trim(),
        environmentVariables: env,
        envVarRequirements: [...configReqs, ...keys.map((name) => ({ name, kind: "secret", required: true }))],
        defaultBackendTargetKey: target,
        compatibilityByTargetKey: { [target]: true },
        isBuiltIn: false,
        createdAt: typeof prev?.createdAt === "number" ? prev.createdAt : now,
        updatedAt: now,
        version: str(prev?.version) || "1.0.0",
    };
    if (prev?.authMode === "machineLogin" && (env.length || keys.length)) {
        delete next.authMode;
        delete next.requiresMachineLoginTargetKey;
        delete next.requiresMachineLogin;
    }
    return { ...s, profiles: prev ? list.map((p) => (p === prev ? next : p)) : [...list, next] };
}

export function withProfileDeleted(s: AccountSettings, id: string): AccountSettings {
    const enabled = { ...objOf(s.profileEnabledById) };
    delete enabled[id];
    const bindings = { ...objOf(s.secretBindingsByProfileId) };
    delete bindings[id];
    return { ...s, profiles: arr(s.profiles).filter((p) => p.id !== id), profileEnabledById: enabled, secretBindingsByProfileId: bindings };
}

// ---- saved keys ----

export const KEY_KINDS = ["apiKey", "token", "password", "other"] as const;
export type KeyKind = (typeof KEY_KINDS)[number];
export type SavedKey = {
    id: string;
    name: string;
    kind: KeyKind;
    /** Stored in a form this page can send. Keys sealed by the old phone app need typing in again. */
    readable: boolean;
};

const plainValue = (raw: unknown) => {
    const v = objOf(raw).value;
    return typeof v === "string" && v.trim() ? v.trim() : null;
};

export function savedKeys(s: AccountSettings): SavedKey[] {
    return arr(s.secrets)
        .filter((k) => str(k.id) && str(k.name))
        .map((k) => ({
            id: str(k.id),
            name: str(k.name),
            kind: (KEY_KINDS as readonly string[]).includes(str(k.kind)) ? (k.kind as KeyKind) : "apiKey",
            readable: plainValue(k.encryptedValue) !== null,
        }));
}

/** Adds or renames a key; `value` null keeps the stored value (a new key needs one). */
export function withKeySaved(s: AccountSettings, key: { id: string; name: string; kind: KeyKind }, value: string | null, now: number): AccountSettings {
    const list = arr(s.secrets);
    const prev = list.find((k) => k.id === key.id);
    const name = key.name.trim().slice(0, 100);
    const v = value?.trim() ?? "";
    if (!name || (!prev && !v)) return s;
    const next: Obj = {
        ...prev,
        id: key.id,
        name,
        kind: key.kind,
        encryptedValue: v ? { _isSecretValue: true, value: v } : prev?.encryptedValue,
        createdAt: typeof prev?.createdAt === "number" ? prev.createdAt : now,
        updatedAt: now,
    };
    return { ...s, secrets: prev ? list.map((k) => (k === prev ? next : k)) : [...list, next] };
}

/** Deletes a key and every profile link to it. */
export function withKeyDeleted(s: AccountSettings, id: string): AccountSettings {
    const bindings: Obj = {};
    for (const [profileId, raw] of Object.entries(objOf(s.secretBindingsByProfileId))) {
        const kept = Object.fromEntries(Object.entries(objOf(raw)).filter(([, keyId]) => keyId !== id));
        if (Object.keys(kept).length) bindings[profileId] = kept;
    }
    return { ...s, secrets: arr(s.secrets).filter((k) => k.id !== id), secretBindingsByProfileId: bindings };
}

export function keyFor(s: AccountSettings, profileId: string, envName: string): string | null {
    const id = objOf(objOf(s.secretBindingsByProfileId)[profileId])[envName];
    return typeof id === "string" && id.trim() ? id.trim() : null;
}

/** Links a profile's variable to a saved key, or unlinks it with null. */
export function withKeyFor(s: AccountSettings, profileId: string, envName: string, keyId: string | null): AccountSettings {
    const all = { ...objOf(s.secretBindingsByProfileId) };
    const mine = { ...objOf(all[profileId]) };
    if (keyId) mine[envName] = keyId;
    else delete mine[envName];
    if (Object.keys(mine).length) all[profileId] = mine;
    else delete all[profileId];
    return { ...s, secretBindingsByProfileId: all };
}

/**
 * The variables a new session under `p` starts with. Key values come from linked saved keys; a
 * variable with no usable key is listed in `fromMachine`: the machine's own environment must have it.
 */
export function sessionEnv(s: AccountSettings, p: Profile): { env: Record<string, string>; fromMachine: string[] } {
    const env: Record<string, string> = Object.fromEntries(p.env.map((e) => [e.name, e.value]));
    const fromMachine: string[] = [];
    const keys = arr(s.secrets);
    for (const r of p.requirements) {
        if (r.kind !== "secret") continue;
        const id = keyFor(s, p.id, r.name);
        const value = id ? plainValue(keys.find((k) => k.id === id)?.encryptedValue) : null;
        if (value) env[r.name] = value;
        else fromMachine.push(r.name);
    }
    return { env, fromMachine };
}
