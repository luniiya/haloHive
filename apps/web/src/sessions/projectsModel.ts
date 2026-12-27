/**
 * Projects: a bookmarked (machine, folder) pair, kept in account settings so every device sees
 * them. Sessions belong to the project with the same machine and starting folder.
 */

import type { SessionRow } from "@/api/sessions";
import type { AccountSettings } from "@/api/settings";
import { textMatches } from "./searchModel";
import { parseMetadata, sortSessions } from "./sessionModel";

export type Project = { machineId: string; path: string; addedAt: number };

const KEY = "halohiveProjects";
const SUGGEST_KEY = "halohiveSuggestedProjects";

const clean = (path: string) => (path.length > 1 ? path.replace(/\/+$/, "") : path);
export const projectKey = (machineId: string, path: string) => `${machineId}\u0000${clean(path)}`;

export function projectsOf(s: AccountSettings): Project[] {
    const raw = s[KEY];
    if (!Array.isArray(raw)) return [];
    const seen = new Set<string>();
    const out: Project[] = [];
    for (const p of raw) {
        if (!p || typeof p !== "object") continue;
        const { machineId, path, addedAt } = p as Record<string, unknown>;
        if (typeof machineId !== "string" || !machineId || typeof path !== "string" || !path) continue;
        const key = projectKey(machineId, path);
        if (seen.has(key)) continue;
        seen.add(key);
        out.push({ machineId, path: clean(path), addedAt: typeof addedAt === "number" ? addedAt : 0 });
    }
    return out;
}

export function isProject(s: AccountSettings, machineId: string, path: string): boolean {
    const key = projectKey(machineId, path);
    return projectsOf(s).some((p) => projectKey(p.machineId, p.path) === key);
}

/** Adds the project, or removes it when it is already bookmarked. */
export function withProjectToggled(s: AccountSettings, machineId: string, path: string, now: number = Date.now()): AccountSettings {
    const key = projectKey(machineId, path);
    const list = projectsOf(s);
    const next = list.some((p) => projectKey(p.machineId, p.path) === key)
        ? list.filter((p) => projectKey(p.machineId, p.path) !== key)
        : [...list, { machineId, path: clean(path), addedAt: now }];
    return { ...s, [KEY]: next };
}

/** The Suggested row (recent unbookmarked folders) is on until the owner turns it off. */
export const suggestedProjectsEnabled = (s: AccountSettings) => s[SUGGEST_KEY] !== false;
export const withSuggestedProjects = (s: AccountSettings, on: boolean): AccountSettings => ({ ...s, [SUGGEST_KEY]: on });

/** A session's project key, or null when it has no machine or folder. */
export function sessionProjectKey(row: SessionRow): string | null {
    const m = parseMetadata(row.metadata);
    return m.machineId && m.path ? projectKey(m.machineId, m.path) : null;
}

export type ProjectGroup = { project: Project; running: SessionRow[]; stopped: SessionRow[] };

/** Every project with its unarchived sessions (running first, newest first), in bookmark order. */
export function groupByProject(projects: readonly Project[], rows: readonly SessionRow[]): ProjectGroup[] {
    const byKey = new Map<string, SessionRow[]>();
    for (const row of sortSessions(rows)) {
        if (row.archivedAt != null) continue;
        const key = sessionProjectKey(row);
        if (key) byKey.set(key, [...(byKey.get(key) ?? []), row]);
    }
    return projects.map((project) => {
        const all = byKey.get(projectKey(project.machineId, project.path)) ?? [];
        return { project, running: all.filter((r) => r.active), stopped: all.filter((r) => !r.active) };
    });
}

export type Suggestion = { machineId: string; path: string; homeDir: string | null; lastAt: number };

/** Recent folders with sessions that are not bookmarked yet, most recent first. */
export function suggestProjects(projects: readonly Project[], rows: readonly SessionRow[], limit = 3): Suggestion[] {
    const taken = new Set(projects.map((p) => projectKey(p.machineId, p.path)));
    const found = new Map<string, Suggestion>();
    for (const row of rows) {
        const m = parseMetadata(row.metadata);
        if (!m.machineId || !m.path) continue;
        const key = projectKey(m.machineId, m.path);
        if (taken.has(key)) continue;
        const at = row.activeAt || row.updatedAt;
        const cur = found.get(key);
        if (!cur || at > cur.lastAt) found.set(key, { machineId: m.machineId, path: clean(m.path), homeDir: m.homeDir ?? null, lastAt: at });
    }
    return [...found.values()].sort((a, b) => b.lastAt - a.lastAt).slice(0, limit);
}

/** "~/code/x" when the path is under the home dir. */
export function shortPath(path: string, homeDir: string | null | undefined): string {
    if (homeDir && (path === homeDir || path.startsWith(`${homeDir}/`))) return `~${path.slice(homeDir.length)}`;
    return path;
}

export const projectName = (path: string) => clean(path).split("/").pop() || path;

/** Sessions tab: running on top, then stopped ones (shown folded). */
export function splitByRunning(rows: readonly SessionRow[]): { running: SessionRow[]; stopped: SessionRow[] } {
    return { running: rows.filter((r) => r.active), stopped: rows.filter((r) => !r.active) };
}

/**
 * Projects tab search. A project whose name, path or machine matches keeps all its sessions;
 * otherwise it stays only with the sessions that match on their own.
 */
export function filterProjectGroups(groups: readonly ProjectGroup[], query: string, where: (p: Project) => string, rowMatches: (r: SessionRow) => boolean): ProjectGroup[] {
    if (!query.trim()) return [...groups];
    const out: ProjectGroup[] = [];
    for (const g of groups) {
        if (textMatches(query, [projectName(g.project.path), g.project.path, where(g.project)])) {
            out.push(g);
            continue;
        }
        const running = g.running.filter(rowMatches);
        const stopped = g.stopped.filter(rowMatches);
        if (running.length + stopped.length > 0) out.push({ project: g.project, running, stopped });
    }
    return out;
}
