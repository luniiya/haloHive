import type { AccountSettings } from "@/api/settings";
import { ACTION_CATALOG, type ActionCatalogEntry, type ActionSurface } from "./actionCatalog";
import { textMatches } from "./searchModel";

/**
 * What agents may do through haloHive actions (`actionsSettingsV1`, schema in
 * `packages/protocol/src/actions/actionSettings.ts`). Each action can be switched off as a whole or
 * just for agents inside sessions, MCP clients or the `hh` command line. The CLI reads it from
 * account settings. Approval-required surfaces and UI placements are kept as stored but not edited:
 * apps/web has no approvals inbox, and placements belong to the old UI.
 */

type Obj = Record<string, unknown>;
const objOf = (v: unknown): Obj => (v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : {});
const KEY = "actionsSettingsV1";

/** Blocked for in-session agents until the owner allows them (protocol `DEFAULT_ACTIONS_SETTINGS_V1`). */
export const DEFAULT_AGENT_BLOCKED = [
    "session.stop",
    "session.archive",
    "session.unarchive",
    "session.permission.respond",
    "session.user_action.answer",
    "session.usageLimit.consumeResetCredit",
    "approval.request.decide",
    "session.target.primary.set",
    "session.target.tracked.set",
    "session.terminalComposer.clear",
    "session.pendingInput.interruptAndRun",
] as const;

const defaultActions = (): Record<string, Obj> => Object.fromEntries(DEFAULT_AGENT_BLOCKED.map((id) => [id, { disabledSurfaces: ["session_agent"] }]));

/** The stored overrides; with nothing stored yet, the protocol's defaults apply. */
function actionsOf(s: AccountSettings): Record<string, Obj> {
    const raw = objOf(s[KEY]);
    if (raw.v !== 1 || !raw.actions || typeof raw.actions !== "object") return defaultActions();
    return Object.fromEntries(Object.entries(objOf(raw.actions)).map(([id, o]) => [id, objOf(o)]));
}

const surfacesOf = (o: Obj): string[] =>
    (Array.isArray(o.disabledSurfaces) ? o.disabledSurfaces : []).map((x) => (x === "session_control_cli" ? "cli" : x)).filter((x): x is string => typeof x === "string");

export const actionOn = (s: AccountSettings, id: string) => actionsOf(s)[id]?.enabled !== false;

export const actionAllowed = (s: AccountSettings, id: string, surface: ActionSurface) => actionOn(s, id) && !surfacesOf(actionsOf(s)[id] ?? {}).includes(surface);

/** Drops fields that say nothing, so an action back at its plain default leaves no entry. */
function tidy(o: Obj): Obj | null {
    const out: Obj = {};
    for (const [k, v] of Object.entries(o)) {
        if (Array.isArray(v) && v.length === 0) continue;
        if (k === "enabled" && v !== false) continue;
        if (k === "toolExposureModes" && Object.keys(objOf(v)).length === 0) continue;
        out[k] = v;
    }
    return Object.keys(out).length ? out : null;
}

function withAction(s: AccountSettings, id: string, change: (o: Obj) => Obj): AccountSettings {
    const actions = actionsOf(s);
    const next = tidy(change({ ...(actions[id] ?? {}) }));
    const { [id]: _, ...rest } = actions;
    return { ...s, [KEY]: { v: 1, actions: next ? { ...rest, [id]: next } : rest } };
}

export const withActionOn = (s: AccountSettings, id: string, on: boolean) => withAction(s, id, (o) => ({ ...o, enabled: on ? undefined : false }));

export const withActionAllowed = (s: AccountSettings, id: string, surface: ActionSurface, allowed: boolean) =>
    withAction(s, id, (o) => {
        const rest = surfacesOf(o).filter((x) => x !== surface);
        return { ...o, disabledSurfaces: allowed ? rest : [...rest, surface] };
    });

/** Back to the protocol defaults. */
export const withActionsReset = (s: AccountSettings): AccountSettings => {
    const { [KEY]: _, ...rest } = s;
    return rest;
};

/** Where one action is blocked, for its row: everything, some surfaces, or nothing. */
export function actionBlocked(s: AccountSettings, a: ActionCatalogEntry): "all" | ActionSurface[] {
    if (!actionOn(s, a.id)) return "all";
    return a.where.filter((w) => !actionAllowed(s, a.id, w));
}

// --- grouping and search ---

export const ACTION_GROUPS = ["sessions", "runs", "machines", "memory", "prompts", "other"] as const;
export type ActionGroup = (typeof ACTION_GROUPS)[number];

export function actionGroup(id: string): ActionGroup {
    if (/^(review|subagents|execution)\./.test(id)) return "runs";
    if (/^sessions?\./.test(id)) return "sessions";
    if (/^(machines|servers|paths|agents)\./.test(id)) return "machines";
    if (id.startsWith("memory.")) return "memory";
    if (id.startsWith("prompt_")) return "prompts";
    return "other";
}

/** Catalog entries matching the search, by group, in catalog order; empty groups left out. */
export function groupedActions(query: string, catalog: readonly ActionCatalogEntry[] = ACTION_CATALOG): [ActionGroup, ActionCatalogEntry[]][] {
    const hits = catalog.filter((a) => textMatches(query, [a.title, a.desc, a.id]));
    return ACTION_GROUPS.map((g) => [g, hits.filter((a) => actionGroup(a.id) === g)] as [ActionGroup, ActionCatalogEntry[]]).filter(([, list]) => list.length > 0);
}
