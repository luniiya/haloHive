/**
 * Memory search settings. They live on each machine (the daemon's `settings.memory`, schema
 * `packages/protocol/src/memory/memorySettings.ts`), read and written whole over the machine RPCs
 * `daemon.memory.settings.get` / `.set`; the daemon fills defaults and stamps `enabledAtMs`.
 * The page edits the everyday choices; tuning (hints/deep/worker numbers) and custom embedding
 * models are kept as they are.
 */

type Obj = Record<string, unknown>;
const objOf = (v: unknown): Obj => (v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : {});
const oneOf = <T extends string>(v: unknown, list: readonly T[], fallback: T): T => (list.includes(v as T) ? (v as T) : fallback);
const intIn = (v: unknown, min: number, max: number, fallback: number) => (typeof v === "number" && Number.isInteger(v) && v >= min && v <= max ? v : fallback);

export const MEMORY_RPC = { get: "daemon.memory.settings.get", set: "daemon.memory.settings.set", status: "daemon.memory.status" } as const;
export const METHOD_NOT_AVAILABLE = "RPC_METHOD_NOT_AVAILABLE";

export const INDEX_MODES = ["hints", "deep"] as const;
export const BACKFILL = ["new_only", "last_30_days", "all_history"] as const;
export const COVERAGE = ["full", "latest_days", "latest_messages", "since_enabled"] as const;
export const CONTENT_KEYS = ["includeUserMessages", "includeAssistantMessages", "includeReasoning", "includeToolSummaries", "includeToolOutputs"] as const;
/** `custom` only shows when a machine already has it; the page can't set one up. */
export const EMBEDDINGS = ["disabled", "balanced", "long_context", "quality", "custom"] as const;

export type ContentKey = (typeof CONTENT_KEYS)[number];
export type Embeddings = (typeof EMBEDDINGS)[number];
export type Coverage = (typeof COVERAGE)[number];

export type MemoryView = {
    enabled: boolean;
    indexMode: (typeof INDEX_MODES)[number];
    backfill: (typeof BACKFILL)[number];
    coverage: Coverage;
    coverageDays: number;
    coverageMessages: number;
    content: Record<ContentKey, boolean>;
    deleteOnDisable: boolean;
    embeddings: Embeddings;
    budgetLightMb: number;
    budgetDeepMb: number;
};

const CONTENT_DEFAULTS: Record<ContentKey, boolean> = { includeUserMessages: true, includeAssistantMessages: true, includeReasoning: false, includeToolSummaries: false, includeToolOutputs: false };

function embeddingsOf(raw: Obj): Embeddings {
    const e = objOf(raw.embeddings);
    if (e.mode === "custom") return "custom";
    if (e.mode === "preset") return oneOf(e.presetId, ["balanced", "long_context", "quality"] as const, "balanced");
    if (e.enabled === true) return "balanced"; // legacy v1 shape
    return "disabled";
}

export function memoryView(raw: unknown): MemoryView {
    const s = objOf(raw);
    const cov = objOf(s.coveragePolicy);
    const content = objOf(s.contentPolicy);
    const budgets = objOf(s.budgets);
    return {
        enabled: s.enabled === true,
        indexMode: oneOf(s.indexMode, INDEX_MODES, "hints"),
        backfill: oneOf(s.backfillPolicy, BACKFILL, "new_only"),
        coverage: oneOf(cov.type, COVERAGE, "full"),
        coverageDays: intIn(cov.days, 1, 3650, 30),
        coverageMessages: intIn(cov.maxSemanticMessagesPerSession, 1, 100_000, 1000),
        content: Object.fromEntries(CONTENT_KEYS.map((k) => [k, typeof content[k] === "boolean" ? content[k] : CONTENT_DEFAULTS[k]])) as Record<ContentKey, boolean>,
        deleteOnDisable: s.deleteOnDisable === true,
        embeddings: embeddingsOf(s),
        budgetLightMb: intIn(budgets.maxDiskMbLight, 1, 1_000_000, 250),
        budgetDeepMb: intIn(budgets.maxDiskMbDeep, 1, 1_000_000, 1500),
    };
}

export type MemoryChange =
    | { enabled: boolean }
    | { indexMode: MemoryView["indexMode"] }
    | { backfill: MemoryView["backfill"] }
    | { coverage: Coverage; days?: number; messages?: number }
    | { content: ContentKey; on: boolean }
    | { deleteOnDisable: boolean }
    | { embeddings: Exclude<Embeddings, "custom"> }
    | { budget: "light" | "deep"; mb: number };

/** The whole record to send back, with one change applied and every other field kept. */
export function withMemoryChange(raw: unknown, c: MemoryChange): Obj {
    const s: Obj = { v: 1, ...objOf(raw) };
    const v = memoryView(s);
    if ("enabled" in c) return { ...s, enabled: c.enabled };
    if ("indexMode" in c) return { ...s, indexMode: c.indexMode };
    if ("backfill" in c) return { ...s, backfillPolicy: c.backfill };
    if ("deleteOnDisable" in c) return { ...s, deleteOnDisable: c.deleteOnDisable };
    if ("content" in c) return { ...s, contentPolicy: { ...objOf(s.contentPolicy), [c.content]: c.on } };
    if ("budget" in c) return { ...s, budgets: { ...objOf(s.budgets), [c.budget === "light" ? "maxDiskMbLight" : "maxDiskMbDeep"]: clampInt(c.mb, 1, 1_000_000) } };
    if ("coverage" in c) {
        const policy: Obj = { type: c.coverage };
        if (c.coverage === "latest_days") policy.days = clampInt(c.days ?? v.coverageDays, 1, 3650);
        if (c.coverage === "latest_messages") policy.maxSemanticMessagesPerSession = clampInt(c.messages ?? v.coverageMessages, 1, 100_000);
        return { ...s, coveragePolicy: policy };
    }
    const e = objOf(s.embeddings);
    const keep = { custom: e.custom ?? null, ...(e.blend ? { blend: e.blend } : {}) };
    return { ...s, embeddings: c.embeddings === "disabled" ? { mode: "disabled", presetId: e.presetId ?? "balanced", ...keep } : { mode: "preset", presetId: c.embeddings, ...keep } };
}

const clampInt = (n: number, min: number, max: number) => Math.min(max, Math.max(min, Math.round(Number.isFinite(n) ? n : min)));

/** Reads a typed-in whole number, or null when it isn't one. */
export function parseCount(text: string): number | null {
    const t = text.trim();
    return /^\d{1,7}$/.test(t) ? Number(t) : null;
}

// --- status ---

export type MemoryStatus = { state: string; sessions: number; queued: number; failed: number; bytes: number; lastIndexedAt: number | null; embeddings: string | null };

export function memoryStatus(raw: unknown): MemoryStatus | null {
    const s = objOf(raw);
    if (s.v !== 1) return null;
    const content = objOf(s.indexContent);
    const queue = objOf(s.queue);
    const worker = objOf(s.worker);
    const num = (x: unknown) => (typeof x === "number" && Number.isFinite(x) ? x : 0);
    return {
        state: typeof worker.state === "string" ? worker.state : s.enabled ? "idle" : "disabled",
        sessions: num(content.searchableSessionCount),
        queued: num(queue.queuedSessionCount) + num(queue.indexingSessionCount),
        failed: num(queue.failedSessionCount),
        bytes: num(s.tier1DbBytes) + num(s.deepDbBytes),
        lastIndexedAt: typeof content.lastIndexedAtMs === "number" ? content.lastIndexedAtMs : null,
        embeddings: s.embeddingsEnabled === true && typeof s.embeddingsRuntimeState === "string" ? s.embeddingsRuntimeState : null,
    };
}
