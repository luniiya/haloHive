import type { AccountSettings } from "@/api/settings";

/**
 * Sub-agent settings: the guidance the CLI adds to coding agents' system prompts
 * (`executionRunsGuidance*`, built in `packages/protocol` prompts) and the spawn policy it
 * checks when an agent starts another session (`sessionAgentSpawnPolicyV1`).
 */

type Obj = Record<string, unknown>;
const objOf = (v: unknown): Obj => (v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : {});
const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

// --- guidance on/off and its character budget ---

export const guidanceEnabled = (s: AccountSettings) => s.executionRunsGuidanceEnabled !== false;

export const BUDGET = { min: 200, max: 50_000, default: 4_000 } as const;
export function guidanceMaxChars(s: AccountSettings): number {
    const v = s.executionRunsGuidanceMaxChars;
    return typeof v === "number" && Number.isFinite(v) ? Math.min(BUDGET.max, Math.max(BUDGET.min, Math.floor(v))) : BUDGET.default;
}
/** Digits only; anything outside the range is clamped, nothing usable resets to the default. */
export function withGuidanceMaxChars(s: AccountSettings, text: string): AccountSettings {
    const n = Number(text.replace(/[^0-9]/g, "") || NaN);
    const v = Number.isFinite(n) ? Math.min(BUDGET.max, Math.max(BUDGET.min, n)) : BUDGET.default;
    return { ...s, executionRunsGuidanceMaxChars: v };
}

// --- guidance rules ---

export const INTENTS = ["review", "plan", "delegate"] as const;
export type Intent = (typeof INTENTS)[number];

export type GuidanceRule = {
    id: string;
    description: string;
    title?: string;
    enabled?: boolean;
    suggestedIntent?: Intent;
    suggestedBackendTarget?: Obj;
    suggestedModelId?: string;
    exampleToolCalls?: string[];
};

const RULES_KEY = "executionRunsGuidanceEntries";

/** The stored rules; entries without an id or a description are dropped (the CLI skips them too). */
export function guidanceRules(s: AccountSettings): GuidanceRule[] {
    const raw = s[RULES_KEY];
    if (!Array.isArray(raw)) return [];
    return raw.flatMap((item): GuidanceRule[] => {
        const o = objOf(item);
        const id = str(o.id);
        if (!id || !str(o.description)) return [];
        return [o as GuidanceRule];
    });
}

export const withRuleSaved = (s: AccountSettings, rule: GuidanceRule): AccountSettings => {
    const rules = guidanceRules(s);
    const at = rules.findIndex((r) => r.id === rule.id);
    return { ...s, [RULES_KEY]: at < 0 ? [...rules, rule] : rules.map((r, i) => (i === at ? rule : r)) };
};

export const withRuleDeleted = (s: AccountSettings, id: string): AccountSettings => ({ ...s, [RULES_KEY]: guidanceRules(s).filter((r) => r.id !== id) });

/** What the rule dialog edits. Agent and intent are "" for none. */
export type RuleDraft = { title: string; description: string; enabled: boolean; intent: Intent | ""; agentId: string; modelId: string; examples: string };

/** The suggested agent, when the rule names a built-in one. */
export function ruleAgentId(rule: GuidanceRule): string {
    const t = objOf(rule.suggestedBackendTarget);
    return t.kind === "builtInAgent" ? str(t.agentId) : "";
}

export function draftOf(rule: GuidanceRule | null): RuleDraft {
    return {
        title: rule?.title ?? "",
        description: rule?.description ?? "",
        enabled: rule?.enabled !== false,
        intent: INTENTS.includes(rule?.suggestedIntent as Intent) ? rule!.suggestedIntent! : "",
        agentId: rule ? ruleAgentId(rule) : "",
        modelId: rule?.suggestedModelId ?? "",
        examples: (rule?.exampleToolCalls ?? []).join("\n"),
    };
}

/**
 * Builds the stored rule from the dialog. Empty fields are left out, as the old app saved them;
 * a target that is not a built-in agent (a configured ACP backend) is kept unless an agent is picked.
 */
export function ruleFromDraft(id: string, d: RuleDraft, previous: GuidanceRule | null): GuidanceRule {
    const prevTarget = previous?.suggestedBackendTarget;
    const keepTarget = prevTarget && !ruleAgentId(previous!) && !d.agentId;
    const examples = d.examples.split("\n").map((l) => l.trim()).filter(Boolean);
    return {
        id,
        description: d.description.trim(),
        ...(d.enabled ? {} : { enabled: false }),
        ...(d.title.trim() ? { title: d.title.trim() } : {}),
        ...(d.intent ? { suggestedIntent: d.intent } : {}),
        ...(d.agentId ? { suggestedBackendTarget: { kind: "builtInAgent", agentId: d.agentId } } : keepTarget ? { suggestedBackendTarget: prevTarget } : {}),
        ...(d.modelId.trim() ? { suggestedModelId: d.modelId.trim() } : {}),
        ...(examples.length ? { exampleToolCalls: examples } : {}),
    };
}

export const newRuleId = () => `guidance_${crypto.randomUUID()}`;

// --- what an agent may change when it starts another session ---

export const SPAWN_POLICY_KEYS = [
    "allowCustomDirectory",
    "allowCrossMachine",
    "allowBackendTargetOverride",
    "allowModelOverride",
    "allowPermissionModeOverride",
    "allowAgentModeOverride",
    "allowConfigOptionOverrides",
    "allowProfileOverride",
    "allowEnvironmentVariables",
    "allowConnectedServicesOverride",
    "allowMcpSelectionOverride",
    "allowTranscriptStorageOverride",
] as const;
export type SpawnPolicyKey = (typeof SPAWN_POLICY_KEYS)[number];

const POLICY_KEY = "sessionAgentSpawnPolicyV1";

/** Every permission defaults to allowed. */
export const spawnAllowed = (s: AccountSettings, key: SpawnPolicyKey) => objOf(s[POLICY_KEY])[key] !== false;

/** Writes the whole policy so the stored record is always complete. */
export function withSpawnAllowed(s: AccountSettings, key: SpawnPolicyKey, allowed: boolean): AccountSettings {
    const policy: Obj = { v: 1 };
    for (const k of SPAWN_POLICY_KEYS) policy[k] = k === key ? allowed : spawnAllowed(s, k);
    return { ...s, [POLICY_KEY]: policy };
}
