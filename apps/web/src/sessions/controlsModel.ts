/** Per-session agent controls kept in session metadata: permission mode and model. */

type Meta = Record<string, unknown>;

/** Modes offered in the picker, in menu order. `safe-yolo` is shown as "Auto". */
export const PERMISSION_MODES = ["default", "acceptEdits", "plan", "read-only", "safe-yolo", "yolo"] as const;
export type PermissionMode = (typeof PERMISSION_MODES)[number] | "bypassPermissions";

const KNOWN = new Set<string>([...PERMISSION_MODES, "bypassPermissions"]);

export type ModelChoice = { id: string; name: string; description?: string };
export type ConfigOptionChoice = { value: string; name: string; description?: string };
export type ConfigOption = {
    id: string;
    name: string;
    description?: string;
    /** Active value: newest UI override, else what the agent reported. */
    value: string;
    options: ConfigOptionChoice[];
    /** True while a UI pick is newer than what the agent last reported. */
    pending: boolean;
};

export type SessionControls = {
    permissionMode: PermissionMode;
    /** Models the agent reported, or [] when it reported none. */
    models: ModelChoice[];
    /** The chosen model: the newest UI override, else what the agent runs. */
    modelId: string | null;
    /** A model picked here that the agent hasn't reported running yet; sent with the next message. */
    pendingModel: string | null;
    /** Modes the agent itself reports (ACP agents), or [] when it has none. */
    agentModes: ModelChoice[];
    /** The chosen agent mode: the newest UI override, else what the agent runs. */
    agentModeId: string | null;
    /** Selectable session/model options such as reasoning_effort (effort first). */
    configOptions: ConfigOption[];
};

const MODE_OVERRIDE_KEY = "sessionModeOverrideV1";
const LEGACY_MODE_OVERRIDE_KEY = "acpSessionModeOverrideV1";
const CONFIG_OVERRIDE_KEYS = ["sessionConfigOptionOverridesV1", "acpConfigOptionOverridesV1"] as const;

const isObject = (v: unknown): v is Meta => Boolean(v) && typeof v === "object" && !Array.isArray(v);
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);

export function parseMeta(raw: string | null | undefined): Meta {
    if (!raw) return {};
    try {
        const v = JSON.parse(raw) as unknown;
        return isObject(v) ? v : {};
    } catch {
        return {};
    }
}

/** The newest well-formed state among `keys` whose `list` is an array (the CLI writes under two keys). */
function newest(meta: Meta, keys: string[], list: string) {
    let best: Meta | null = null;
    for (const key of keys) {
        const v = meta[key];
        if (isObject(v) && Array.isArray(v[list]) && (!best || num(v.updatedAt) > num(best.updatedAt))) best = v;
    }
    return best;
}
const modelsState = (meta: Meta) => newest(meta, ["sessionModelsV1", "acpSessionModelsV1"], "availableModels");

export function choices(list: unknown): ModelChoice[] {
    const out: ModelChoice[] = [];
    for (const m of (Array.isArray(list) ? list : []) as unknown[]) {
        if (isObject(m) && typeof m.id === "string" && m.id && typeof m.name === "string")
            out.push({ id: m.id, name: m.name, ...(typeof m.description === "string" ? { description: m.description } : {}) });
    }
    return out;
}

function agentMode(meta: Meta): { agentModes: ModelChoice[]; agentModeId: string | null } {
    const state = newest(meta, ["sessionModesV1", "acpSessionModesV1"], "availableModes");
    const agentModes = choices(state?.availableModes);
    if (agentModes.length === 0) return { agentModes, agentModeId: null };
    const current = typeof state?.currentModeId === "string" && state.currentModeId ? state.currentModeId : null;
    const override = [MODE_OVERRIDE_KEY, LEGACY_MODE_OVERRIDE_KEY]
        .map((k) => meta[k])
        .filter(isObject)
        .sort((a, b) => num(b.updatedAt) - num(a.updatedAt))[0];
    const overrideId = typeof override?.modeId === "string" && override.modeId ? override.modeId : null;
    const overrideNewer = overrideId !== null && num(override?.updatedAt) > num(state?.updatedAt);
    return { agentModes, agentModeId: overrideNewer ? overrideId : (current ?? overrideId) };
}

function stringVal(v: unknown): string | null {
    if (typeof v === "string") return v.trim() ? v : null;
    if (typeof v === "number" && Number.isFinite(v)) return String(v);
    if (typeof v === "boolean") return v ? "true" : "false";
    return null;
}

type RawOption = { id: string; name: string; description?: string; category: string; reported: string; options: ConfigOptionChoice[]; updatedAt: number };

const normToken = (v: unknown) => (typeof v === "string" ? v.trim().toLowerCase().replace(/[\s_-]+/g, "-") : "");

function parseOptions(list: unknown, updatedAt: number): RawOption[] {
    const out: RawOption[] = [];
    for (const raw of (Array.isArray(list) ? list : []) as unknown[]) {
        if (!isObject(raw) || typeof raw.id !== "string" || !raw.id || typeof raw.name !== "string") continue;
        const opts: ConfigOptionChoice[] = [];
        for (const o of (Array.isArray(raw.options) ? raw.options : []) as unknown[]) {
            const value = isObject(o) ? stringVal(o.value) : null;
            if (!value || !isObject(o) || typeof o.name !== "string") continue;
            opts.push({ value, name: o.name, ...(typeof o.description === "string" ? { description: o.description } : {}) });
        }
        if (opts.length === 0) continue;
        const reported = stringVal(raw.currentValue) ?? opts[0]!.value;
        out.push({
            id: raw.id,
            name: raw.name,
            ...(typeof raw.description === "string" ? { description: raw.description } : {}),
            category: normToken(raw.category),
            reported,
            options: opts,
            updatedAt,
        });
    }
    return out;
}

function newestOverrides(meta: Meta): { updatedAt: number; overrides: Record<string, { updatedAt: number; value: unknown }> } | null {
    let best: Meta | null = null;
    for (const key of CONFIG_OVERRIDE_KEYS) {
        const v = meta[key];
        if (isObject(v) && isObject(v.overrides) && (!best || num(v.updatedAt) > num(best.updatedAt))) best = v;
    }
    if (!best) return null;
    const overrides: Record<string, { updatedAt: number; value: unknown }> = {};
    for (const [k, entry] of Object.entries(best.overrides as Meta)) {
        if (isObject(entry)) overrides[k] = { updatedAt: num(entry.updatedAt), value: entry.value };
    }
    return { updatedAt: num(best.updatedAt), overrides };
}

const isModelConfigOption = (o: RawOption) => o.id === "model" || o.id === "models" || o.category === "model" || o.category === "model-config";
const isModeConfigOption = (o: RawOption) => o.id === "mode" || o.category === "mode" || o.name.trim().toLowerCase() === "mode";
const isEffortConfigOption = (o: ConfigOption) => o.id === "reasoning_effort" || o.id === "thought_level";

function readConfigOptions(meta: Meta, modelState: Meta | null, modelId: string | null, hideModel: boolean, hideMode: boolean): ConfigOption[] {
    const byId = new Map<string, RawOption>();
    const add = (opt: RawOption) => {
        if (hideModel && isModelConfigOption(opt)) return;
        if (hideMode && isModeConfigOption(opt)) return;
        const prev = byId.get(opt.id);
        if (!prev || opt.updatedAt >= prev.updatedAt) byId.set(opt.id, opt);
    };
    // Per-model options (Claude, Codex, Grok, OpenCode, etc.)
    const avail = Array.isArray(modelState?.availableModels) ? (modelState.availableModels as unknown[]) : [];
    const entry = avail.find((m) => isObject(m) && m.id === modelId) ?? avail.find((m) => isObject(m) && m.id === modelState?.currentModelId);
    if (isObject(entry)) for (const o of parseOptions(entry.modelOptions, num(modelState?.updatedAt))) add(o);
    // Session-level config options (ACP backends)
    const cfgState = newest(meta, ["sessionConfigOptionsV1", "acpConfigOptionsV1"], "configOptions");
    if (cfgState) for (const o of parseOptions(cfgState.configOptions, num(cfgState.updatedAt))) add(o);

    const ovRoot = newestOverrides(meta);
    const list = [...byId.values()].map((o): ConfigOption => {
        const ov = ovRoot?.overrides[o.id];
        const ovVal = ov ? stringVal(ov.value) : null;
        const ovNewer = ovVal !== null && ov!.updatedAt > o.updatedAt;
        const value = ovNewer ? ovVal : o.reported;
        return {
            id: o.id,
            name: o.name,
            ...(o.description ? { description: o.description } : {}),
            value,
            options: o.options,
            pending: ovNewer && ovVal !== o.reported,
        };
    });
    // Put reasoning_effort / thought_level first so Effort always sits right next to the model chip.
    return list.sort((a, b) => (isEffortConfigOption(a) ? -1 : isEffortConfigOption(b) ? 1 : 0));
}

/** The model a session runs, or is about to: a newer pick wins over what the agent last reported. */
export function sessionModel(meta: Meta): Pick<SessionControls, "modelId" | "pendingModel"> {
    const state = modelsState(meta);
    const override = isObject(meta.modelOverrideV1) ? meta.modelOverrideV1 : null;
    const current = typeof state?.currentModelId === "string" ? state.currentModelId : null;
    const overrideId = typeof override?.modelId === "string" && override.modelId ? override.modelId : null;
    const overrideNewer = overrideId !== null && num(override?.updatedAt) > num(state?.updatedAt);
    return { modelId: overrideNewer ? overrideId : (current ?? overrideId), pendingModel: overrideNewer && overrideId !== current ? overrideId : null };
}

export function readControls(meta: Meta): SessionControls {
    const mode = typeof meta.permissionMode === "string" && KNOWN.has(meta.permissionMode) ? (meta.permissionMode as PermissionMode) : "default";
    const state = modelsState(meta);
    const models = choices(state?.availableModels);
    const { modelId, pendingModel } = sessionModel(meta);
    const modes = agentMode(meta);
    return {
        permissionMode: mode,
        models,
        modelId,
        pendingModel,
        ...modes,
        configOptions: readConfigOptions(meta, state, modelId, models.length > 0, modes.agentModes.length > 0),
    };
}

/** Timestamps only move forward, so a stale clock can't lose to an older write. */
const nextStamp = (prev: unknown, now: number) => Math.max(now, num(prev) + 1);

export function withPermissionMode(meta: Meta, mode: PermissionMode, now: number): Meta {
    return { ...meta, permissionMode: mode, permissionModeUpdatedAt: nextStamp(meta.permissionModeUpdatedAt, now) };
}

export function withModel(meta: Meta, modelId: string, now: number): Meta {
    const prev = Math.max(num(modelsState(meta)?.updatedAt), isObject(meta.modelOverrideV1) ? num(meta.modelOverrideV1.updatedAt) : 0);
    return { ...meta, modelOverrideV1: { v: 1, updatedAt: nextStamp(prev, now), modelId } };
}

/** Requests an agent mode; the agent's runner applies it from metadata. */
export function withAgentMode(meta: Meta, modeId: string, now: number): Meta {
    const prev = Math.max(num(newest(meta, ["sessionModesV1", "acpSessionModesV1"], "availableModes")?.updatedAt), ...[MODE_OVERRIDE_KEY, LEGACY_MODE_OVERRIDE_KEY].map((k) => (isObject(meta[k]) ? num((meta[k] as Meta).updatedAt) : 0)));
    return { ...meta, [MODE_OVERRIDE_KEY]: { v: 1, updatedAt: nextStamp(prev, now), modeId } };
}

/** Requests a session/model config option (e.g. reasoning_effort). Writes both canonical and legacy keys. */
export function withConfigOption(meta: Meta, configId: string, value: string, now: number): Meta {
    const prev = newestOverrides(meta);
    const prevStamp = Math.max(prev?.updatedAt ?? 0, prev?.overrides[configId]?.updatedAt ?? 0);
    const updatedAt = nextStamp(prevStamp, now);
    const next = {
        v: 1,
        updatedAt,
        overrides: {
            ...(prev?.overrides ?? {}),
            [configId]: { updatedAt, value },
        },
    };
    return { ...meta, sessionConfigOptionOverridesV1: next, acpConfigOptionOverridesV1: next };
}

/**
 * Meta for an outgoing user message. The CLI applies `permissionMode` from every message, so it must
 * be the session's mode, never a fixed default. `model` and `reasoningEffort` go along while a pick is pending.
 */
export function messageMeta(controls: SessionControls) {
    const { pendingModel, configOptions } = controls;
    const effort = configOptions.find((o) => o.id === "reasoning_effort" && o.pending);
    return {
        sentFrom: "web",
        source: "ui",
        permissionMode: controls.permissionMode,
        ...(pendingModel ? { model: pendingModel === "default" ? null : pendingModel } : {}),
        ...(effort ? { reasoningEffort: effort.value } : {}),
    };
}

/** What the agent is told when the user presses stop (same words as the CLI's own interrupt). */
export const ABORT_REASON =
    "The user doesn't want to proceed with this tool use. The tool use was rejected (eg. if it was a file edit, the new_string was NOT written to the file). STOP what you are doing and wait for the user to tell you how to proceed.";
