import { textMatches } from "./searchModel";

/** The settings menu: one row per category, each opening its own page. */
export type SettingsGroup = "account" | "general" | "agents" | "sessions" | "system";
export const SETTINGS_GROUPS: readonly SettingsGroup[] = ["account", "general", "agents", "sessions", "system"];

export type SettingsCategoryId =
    | "account"
    | "admin"
    | "machines"
    | "stats"
    | "appearance"
    | "hive"
    | "features"
    | "agents"
    | "profiles"
    | "subagents"
    | "mcp"
    | "actions"
    | "memory"
    | "composer"
    | "sessions"
    | "transcript"
    | "permissions"
    | "limits"
    | "resume"
    | "terminal"
    | "attachments"
    | "automations"
    | "notifications"
    | "status"
    | "bugs"
    | "about";

export type SettingsCategory = { id: SettingsCategoryId; to: string; group: SettingsGroup; adminOnly?: boolean };

const cat = (id: SettingsCategoryId, group: SettingsGroup, to = `/settings/${id}`, adminOnly?: boolean): SettingsCategory => ({ id, to, group, ...(adminOnly ? { adminOnly } : {}) });

export const SETTINGS_CATEGORIES: readonly SettingsCategory[] = [
    cat("account", "account"),
    cat("admin", "account", "/settings/admin", true),
    cat("machines", "account", "/machines"),
    cat("stats", "account", "/stats"),
    cat("appearance", "general"),
    cat("hive", "general"),
    cat("agents", "agents"),
    cat("profiles", "agents"),
    cat("subagents", "agents"),
    cat("mcp", "agents"),
    cat("actions", "agents"),
    cat("memory", "agents"),
    cat("composer", "sessions"),
    cat("sessions", "sessions"),
    cat("permissions", "sessions"),
    cat("limits", "sessions"),
    cat("terminal", "sessions"),
    cat("automations", "sessions", "/automations"),
    cat("notifications", "system"),
    cat("status", "system"),
    cat("bugs", "system"),
];

/**
 * Menu groups with the rows to show: admin-only rows for admins, and with a query only the rows whose
 * texts (title, hint and every setting on that page) match. Empty groups are dropped.
 */
export function menuGroups(
    query: string,
    opts: { isAdmin: boolean; texts: (id: SettingsCategoryId) => readonly (string | null | undefined)[]; available?: (id: SettingsCategoryId) => boolean },
): { group: SettingsGroup; items: SettingsCategory[] }[] {
    const rows = SETTINGS_CATEGORIES.filter((c) => (!c.adminOnly || opts.isAdmin) && (opts.available?.(c.id) ?? true) && textMatches(query, opts.texts(c.id)));
    return SETTINGS_GROUPS.map((group) => ({ group, items: rows.filter((c) => c.group === group) })).filter((g) => g.items.length > 0);
}
