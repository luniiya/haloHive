import type { Envelope, OrgSnapshot } from "@/api/organization";
import type { SessionRow } from "@/api/sessions";
import { displayPath, parseMetadata, sessionTitle, sortSessions } from "./sessionModel";
import { textMatches } from "./searchModel";

export type Folder = { id: string; name: string };
export type Tag = { id: string; label: string };
export type OrgIndex = {
    pinned: Set<string>;
    folderOf: Map<string, string>;
    tagsOf: Map<string, string[]>;
    folders: Folder[];
    tags: Tag[];
};

/** Reads a display envelope field; encrypted ones (old app, E2E accounts) fall back to the key. */
export function displayText(env: Envelope | null, field: "name" | "label", fallback: string): string {
    if (env?.t === "plain" && env.v && typeof env.v === "object") {
        const v = (env.v as Record<string, unknown>)[field];
        if (typeof v === "string" && v.trim()) return v.trim();
    }
    return fallback;
}

const byName = <T extends { name?: string; label?: string }>(a: T, b: T) => (a.name ?? a.label ?? "").localeCompare(b.name ?? b.label ?? "");

export function orgIndex(snap: OrgSnapshot | null): OrgIndex {
    const folders = (snap?.folders ?? []).filter((f) => f.archivedAt == null).map((f) => ({ id: f.folderId, name: displayText(f.display, "name", f.folderKey) }));
    const tags = (snap?.tags ?? []).filter((t) => t.archivedAt == null).map((t) => ({ id: t.tagId, label: displayText(t.display, "label", t.tagKey) }));
    const live = new Set(folders.map((f) => f.id));
    const liveTags = new Set(tags.map((t) => t.id));
    return {
        pinned: new Set((snap?.pins ?? []).map((p) => p.sessionId)),
        folderOf: new Map((snap?.folderAssignments ?? []).filter((a) => live.has(a.folderId)).map((a) => [a.sessionId, a.folderId])),
        tagsOf: new Map((snap?.tagAssignments ?? []).map((a) => [a.sessionId, a.tagIds.filter((id) => liveTags.has(id))])),
        folders: folders.sort(byName),
        tags: tags.sort(byName),
    };
}

export const tagLabels = (idx: OrgIndex, sid: string) => (idx.tagsOf.get(sid) ?? []).map((id) => idx.tags.find((t) => t.id === id)?.label).filter((x): x is string => !!x);

/** Case- and accent-insensitive match of every word against title, path, host and tags. */
export function matchesQuery(row: SessionRow, idx: OrgIndex, query: string): boolean {
    if (!query.trim()) return true;
    const meta = parseMetadata(row.metadata);
    return textMatches(query, [sessionTitle(meta), displayPath(meta), meta.chatWorkspace, meta.host, row.id, ...tagLabels(idx, row.id)]);
}

export type SidebarGroups = { pinned: SessionRow[]; folders: { folder: Folder; rows: SessionRow[] }[]; rest: SessionRow[] };

/** Sidebar sections: pinned first, then one group per folder (empty ones too, unless searching), then the rest. */
export function groupSessions(rows: readonly SessionRow[], idx: OrgIndex, query = ""): SidebarGroups {
    const sorted = sortSessions(rows).filter((r) => matchesQuery(r, idx, query));
    const pinned = sorted.filter((r) => idx.pinned.has(r.id));
    const unpinned = sorted.filter((r) => !idx.pinned.has(r.id));
    const folders = idx.folders.map((folder) => ({ folder, rows: unpinned.filter((r) => idx.folderOf.get(r.id) === folder.id) })).filter((g) => !query.trim() || g.rows.length > 0);
    const rest = unpinned.filter((r) => !idx.folders.some((f) => f.id === idx.folderOf.get(r.id)));
    return { pinned, folders, rest };
}

/** The collapsed sidebar's icons, in the list's order: every pinned session, then the running ones. */
export function railSessions(groups: SidebarGroups): SessionRow[] {
    return [...groups.pinned, ...[...groups.folders.flatMap((g) => g.rows), ...groups.rest].filter((r) => r.active && r.archivedAt == null)];
}

/** Splits "a, b ,a" into unique trimmed labels. */
export const parseLabels = (text: string) => [...new Set(text.split(",").map((s) => s.trim().replace(/\s+/g, " ")).filter(Boolean))];

export const newOrgId = (prefix: "folder" | "tag", rand: () => number = Math.random) => `${prefix}-${Date.now().toString(36)}${Math.floor(rand() * 36 ** 6).toString(36).padStart(6, "0")}`;
