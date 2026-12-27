import type { AccountSettings } from "@/api/settings";
import { PERMISSION_MODES, type PermissionMode } from "./controlsModel";

/**
 * Account settings the CLI reads (synced through /v2/account/settings). Every reader falls back to the
 * protocol default for missing or junk values; every writer keeps the keys it does not own.
 * Schemas: packages/protocol/src/account/settings/accountSettings.ts, prompts/codingPromptBehaviorV1.ts.
 */

type Obj = Record<string, unknown>;
const objOf = (v: unknown): Obj => (v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : {});
const pick = <T extends string>(v: unknown, allowed: readonly T[], fallback: T): T => (allowed.includes(v as T) ? (v as T) : fallback);

// --- agent prompt behavior (codingPromptBehaviorV1) ---

const behaviorOf = (s: AccountSettings) => objOf(s.codingPromptBehaviorV1);

/** Suggested replies (the agent's <options> block) are off unless explicitly set to "agent". */
export const suggestedRepliesEnabled = (s: AccountSettings) => behaviorOf(s).responseOptions === "agent";

export function withSuggestedReplies(s: AccountSettings, on: boolean): AccountSettings {
    return {
        ...s,
        codingPromptBehaviorV1: { v: 1, sessionTitleUpdates: "initial", ...behaviorOf(s), responseOptions: on ? "agent" : "disabled" },
    };
}

export const TITLE_UPDATE_MODES = ["disabled", "initial", "ongoing"] as const;
export type TitleUpdateMode = (typeof TITLE_UPDATE_MODES)[number];

/** How the agent names the session. The legacy value "agent" means "ongoing". */
export function titleUpdateMode(s: AccountSettings): TitleUpdateMode {
    const raw = behaviorOf(s).sessionTitleUpdates;
    return raw === "agent" ? "ongoing" : pick(raw, TITLE_UPDATE_MODES, "initial");
}

export const withTitleUpdateMode = (s: AccountSettings, mode: TitleUpdateMode): AccountSettings => ({
    ...s,
    codingPromptBehaviorV1: { v: 1, responseOptions: "disabled", ...behaviorOf(s), sessionTitleUpdates: mode },
});

// --- usage limits (usageLimitRecoverySettingsV1) ---

export const USAGE_LIMIT_MODES = ["ask", "auto_wait"] as const;
export const RESUME_PROMPT_MODES = ["standard", "off", "custom"] as const;
export const CUSTOM_RESUME_PROMPT_MAX = 2000;
export type UsageLimitSettings = {
    mode: (typeof USAGE_LIMIT_MODES)[number];
    resumePromptMode: (typeof RESUME_PROMPT_MODES)[number];
    customResumePrompt: string;
};

export function usageLimitSettings(s: AccountSettings): UsageLimitSettings {
    const o = objOf(s.usageLimitRecoverySettingsV1);
    return {
        mode: pick(o.mode, USAGE_LIMIT_MODES, "ask"),
        resumePromptMode: pick(o.resumePromptMode, RESUME_PROMPT_MODES, "standard"),
        customResumePrompt: typeof o.customResumePrompt === "string" ? o.customResumePrompt : "",
    };
}

/** The schema is strict, so the whole object is rewritten with only its known keys. */
export function withUsageLimitSettings(s: AccountSettings, patch: Partial<UsageLimitSettings>): AccountSettings {
    const next = { ...usageLimitSettings(s), ...patch };
    const custom = next.customResumePrompt.trim().slice(0, CUSTOM_RESUME_PROMPT_MAX);
    return {
        ...s,
        usageLimitRecoverySettingsV1: {
            v: 1,
            mode: next.mode,
            promptMode: "standard",
            resumePromptMode: next.resumePromptMode,
            ...(custom ? { customResumePrompt: custom } : {}),
        },
    };
}

// --- plain top-level keys ---

export const QUEUE_DRAIN_MODES = ["one_at_a_time", "drain_all"] as const;
export const QUEUE_TIMINGS = ["after_foreground_ready", "after_runtime_idle"] as const;

export type SessionSettings = {
    queueDrain: (typeof QUEUE_DRAIN_MODES)[number];
    queueTiming: (typeof QUEUE_TIMINGS)[number];
    notifyParentOnRunEnd: boolean;
    coAuthoredBy: boolean;
};

const SESSION_KEYS = {
    queueDrain: "sessionPendingQueueDrainMode",
    queueTiming: "sessionPendingQueueDeliveryTiming",
    notifyParentOnRunEnd: "executionRunsNotifyParentOnCompletionDefault",
    coAuthoredBy: "scmIncludeCoAuthoredBy",
} as const satisfies Record<keyof SessionSettings, string>;

export function sessionSettings(s: AccountSettings): SessionSettings {
    return {
        queueDrain: pick(s[SESSION_KEYS.queueDrain], QUEUE_DRAIN_MODES, "one_at_a_time"),
        queueTiming: pick(s[SESSION_KEYS.queueTiming], QUEUE_TIMINGS, "after_foreground_ready"),
        notifyParentOnRunEnd: s[SESSION_KEYS.notifyParentOnRunEnd] === true,
        // the CLI leaves the trailer out unless this is explicitly true
        coAuthoredBy: s[SESSION_KEYS.coAuthoredBy] === true,
    };
}

export function withSessionSetting<K extends keyof SessionSettings>(s: AccountSettings, key: K, value: SessionSettings[K]): AccountSettings {
    return { ...s, [SESSION_KEYS[key]]: value };
}

// --- composer ---

/** Enter sends by default with a keyboard; on touch screens Enter is a newline unless turned on. Separate keys, as in the old app. */
const enterKey = (touch: boolean) => (touch ? "agentInputEnterToSendNative" : "agentInputEnterToSend");
export const enterSends = (s: AccountSettings, touch: boolean) => (touch ? s[enterKey(true)] === true : s[enterKey(false)] !== false);
export const withEnterSends = (s: AccountSettings, touch: boolean, on: boolean): AccountSettings => ({ ...s, [enterKey(touch)]: on });

/**
 * A message sent while the agent is working: "steer" slips it in between tool calls (the agent
 * reads it mid-answer); "wait" holds it until the answer is done. Same key as the old app.
 */
export type BusySend = "steer" | "wait";
export const BUSY_SENDS: readonly BusySend[] = ["steer", "wait"];
const BUSY_KEY = "sessionBusySteerSendPolicy";
export const busySend = (s: AccountSettings): BusySend => (s[BUSY_KEY] === "server_pending" ? "wait" : "steer");
export const withBusySend = (s: AccountSettings, v: BusySend): AccountSettings => ({ ...s, [BUSY_KEY]: v === "wait" ? "server_pending" : "steer_immediately" });
/** The pending-queue action sent with each message. A steer only happens when the agent is busy and can take one. */
export const busyRequestedAction = (s: AccountSettings) => ({ v: 1, kind: busySend(s) === "wait" ? "enqueue" : "steer_if_active" }) as const;

// --- default permission mode per agent (also read by the CLI when it starts an agent) ---

const PERMISSION_DEFAULTS_KEY = "sessionDefaultPermissionModeByTargetKey";
const VALID_MODES = new Set<string>([...PERMISSION_MODES, "bypassPermissions"]);
const targetKey = (agentId: string) => `agent:${agentId}`;

export function defaultPermissionMode(s: AccountSettings, agentId: string): PermissionMode {
    const v = objOf(s[PERMISSION_DEFAULTS_KEY])[targetKey(agentId)];
    return typeof v === "string" && VALID_MODES.has(v) ? (v as PermissionMode) : "default";
}

export const withDefaultPermissionMode = (s: AccountSettings, agentId: string, mode: PermissionMode): AccountSettings => ({
    ...s,
    [PERMISSION_DEFAULTS_KEY]: { ...objOf(s[PERMISSION_DEFAULTS_KEY]), [targetKey(agentId)]: mode },
});

// --- terminal host for new sessions (tmux / zellij / herdr), with per-machine overrides ---
// Port of apps/ui sync/domains/settings/terminalSettings.ts; the daemon reads the spawn option it builds.

export const TERMINAL_HOSTS = ["none", "tmux", "zellij", "herdr"] as const;
export type TerminalHost = (typeof TERMINAL_HOSTS)[number];
export type TmuxSettings = { sessionName: string; isolated: boolean; tmpDir: string };
export type TerminalSpawnOptions = { mode: "tmux"; tmux: { sessionName: string; isolated: boolean; tmpDir: string | null } } | { mode: "zellij" } | { mode: "herdr"; herdr: { sessionName: string } };

const TMUX_BY_MACHINE = "sessionTmuxByMachineId";
const HOST_BY_MACHINE = "sessionTerminalHostByMachineId";
const str = (v: unknown) => (typeof v === "string" ? v.trim() : null);

/** The account-wide tmux defaults (name "happy", isolated server, no TMUX_TMPDIR). */
export function tmuxSettings(s: AccountSettings): TmuxSettings {
    return {
        sessionName: str(s.sessionTmuxSessionName) ?? "happy",
        isolated: s.sessionTmuxIsolated !== false,
        tmpDir: str(s.sessionTmuxTmpDir) ?? "",
    };
}

export function withTmuxSettings(s: AccountSettings, patch: Partial<TmuxSettings>): AccountSettings {
    const next = { ...tmuxSettings(s), ...patch };
    return { ...s, sessionTmuxSessionName: next.sessionName.trim(), sessionTmuxIsolated: next.isolated, sessionTmuxTmpDir: next.tmpDir.trim() || null };
}

const machineTmux = (s: AccountSettings, machineId: string | null) => (machineId ? objOf(s[TMUX_BY_MACHINE])[machineId] : undefined);
const machineHost = (s: AccountSettings, machineId: string) => {
    const v = objOf(s[HOST_BY_MACHINE])[machineId];
    return v === "zellij" || v === "herdr" ? v : undefined;
};

/** The machine's own choice, or null when it follows the account default. */
export function machineTerminalOverride(s: AccountSettings, machineId: string): TerminalHost | null {
    const tmux = machineTmux(s, machineId);
    // a tmux pick wins, as in released apps that only know tmux
    if (tmux && objOf(tmux).useTmux === true) return "tmux";
    const host = machineHost(s, machineId);
    if (host) return host;
    return tmux ? "none" : null;
}

/** The host new sessions start in: the machine's override, else the account default ("legacy" follows sessionUseTmux). */
export function terminalHost(s: AccountSettings, machineId: string | null): TerminalHost {
    const own = machineId ? machineTerminalOverride(s, machineId) : null;
    if (own) return own;
    const global = s.sessionTerminalHost;
    if (global === "legacy" || global === undefined) return s.sessionUseTmux === true ? "tmux" : "none";
    return pick(global, TERMINAL_HOSTS, "none");
}

export const withTerminalHost = (s: AccountSettings, host: TerminalHost): AccountSettings => ({ ...s, sessionTerminalHost: host, sessionUseTmux: host === "tmux" });

/** Sets (or with null clears) one machine's override. Keeps that machine's tmux details. */
export function withMachineTerminalHost(s: AccountSettings, machineId: string, host: TerminalHost | null): AccountSettings {
    const tmuxBy: Obj = { ...objOf(s[TMUX_BY_MACHINE]) };
    const hostBy: Obj = { ...objOf(s[HOST_BY_MACHINE]) };
    delete hostBy[machineId];
    if (host === null) {
        delete tmuxBy[machineId];
    } else {
        const t = tmuxSettings(s);
        const prev = objOf(tmuxBy[machineId]);
        tmuxBy[machineId] = {
            sessionName: typeof prev.sessionName === "string" ? prev.sessionName : t.sessionName,
            isolated: typeof prev.isolated === "boolean" ? prev.isolated : t.isolated,
            tmpDir: typeof prev.tmpDir === "string" || prev.tmpDir === null ? prev.tmpDir : t.tmpDir || null,
            useTmux: host === "tmux",
        };
        if (host === "zellij" || host === "herdr") hostBy[machineId] = host;
    }
    return { ...s, [TMUX_BY_MACHINE]: tmuxBy, [HOST_BY_MACHINE]: hostBy };
}

/** The daemon's `terminal` spawn option, or null to start without a terminal host. */
export function terminalSpawnOptions(s: AccountSettings, machineId: string | null): TerminalSpawnOptions | null {
    const host = terminalHost(s, machineId);
    if (host === "none") return null;
    if (host === "zellij") return { mode: "zellij" };
    if (host === "herdr") return { mode: "herdr", herdr: { sessionName: "default" } };
    const own = objOf(machineTmux(s, machineId));
    const hasOwn = machineTmux(s, machineId) !== undefined;
    const t = tmuxSettings(s);
    // an empty name means "the current or most recent tmux session"
    const sessionName = (hasOwn ? str(own.sessionName) : null) ?? t.sessionName;
    const isolated = hasOwn && typeof own.isolated === "boolean" ? own.isolated : t.isolated;
    const tmpDir = (hasOwn ? str(own.tmpDir) || null : null) ?? (t.tmpDir || null);
    return { mode: "tmux", tmux: { sessionName, isolated, tmpDir } };
}
