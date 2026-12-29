import type { SessionRow } from "@/api/sessions";

export type SessionMetadata = {
    path?: string;
    chatWorkspace?: string;
    chatIcon?: string;
    host?: string;
    homeDir?: string;
    name?: string;
    summary?: { text?: string };
    flavor?: string;
    agentId?: string;
    agent?: string;
    harness?: string;
    permissionMode?: string;
    lifecycleState?: string;
    machineId?: string;
    sessionLogPath?: string;
};

export function parseMetadata(raw: string | null | undefined): SessionMetadata {
    if (!raw) return {};
    try {
        const v = JSON.parse(raw) as unknown;
        return v && typeof v === "object" && !Array.isArray(v) ? (v as SessionMetadata) : {};
    } catch {
        return {};
    }
}

const lastSegment = (path: string) => path.replace(/\/+$/, "").split("/").pop() || path;

/** Title shown for a session: its summary, then a legacy name, then the folder name. */
export function sessionTitle(meta: SessionMetadata): string {
    const summary = meta.summary?.text?.trim();
    if (summary) return summary;
    const name = meta.name?.trim();
    if (name) return name;
    if (meta.path) return lastSegment(meta.path);
    return "";
}

/** "~/proj" style path, shortened against the home dir when known. */
export function displayPath(meta: SessionMetadata): string {
    const path = meta.path ?? "";
    const home = meta.homeDir;
    if (home && (path === home || path.startsWith(home + "/"))) return "~" + path.slice(home.length);
    return path;
}

/** Where a session runs, ssh style: `machine:path`, or whichever half is known. */
export const hostPath = (meta: SessionMetadata): string => [meta.host, displayPath(meta)].filter(Boolean).join(":");

export type SessionStatus ="needs-you" | "working" | "online" | "offline";

export function sessionStatus(row: Pick<SessionRow, "active" | "thinking" | "pendingPermissionRequestCount" | "pendingUserActionRequestCount" | "runtimeActivityState">): SessionStatus {
    if (!row.active) return "offline";
    if ((row.pendingPermissionRequestCount ?? 0) > 0 || (row.pendingUserActionRequestCount ?? 0) > 0) return "needs-you";
    if (row.thinking || row.runtimeActivityState === "active") return "working";
    return "online";
}

export const activityAt = (row: Pick<SessionRow, "meaningfulActivityAt" | "updatedAt">) =>
    row.meaningfulActivityAt ?? row.updatedAt;

/** When a session last had something going on: a message, or a turn that ended (a long one may be quiet until then). */
export const quietSince = (row: Pick<SessionRow, "meaningfulActivityAt" | "updatedAt" | "latestTurnStatusObservedAt" | "latestReadyEventAt">) =>
    Math.max(activityAt(row), row.latestTurnStatusObservedAt ?? 0, row.latestReadyEventAt ?? 0);

/** Sessions that need you first, then active ones, then by latest activity. Archived ones are left out. */
export function sortSessions(rows: readonly SessionRow[]): SessionRow[] {
    const rank: Record<SessionStatus, number> = { "needs-you": 0, working: 1, online: 2, offline: 3 };
    return rows
        .filter((r) => r.archivedAt == null)
        .sort((a, b) => {
            const sa = rank[sessionStatus(a)] <= 2 ? 0 : 1;
            const sb = rank[sessionStatus(b)] <= 2 ? 0 : 1;
            if (sa !== sb) return sa - sb;
            return activityAt(b) - activityAt(a);
        });
}

/** Applies a socket `update-session` body to a row. Fields the update leaves out stay as they were. */
export function applySessionUpdate(row: SessionRow, body: Record<string, unknown>): SessionRow {
    const next: SessionRow = { ...row };
    const meta = body.metadata as { value: string | null; version: number } | undefined;
    if (meta && meta.version > row.metadataVersion) {
        next.metadata = meta.value;
        next.metadataVersion = meta.version;
    }
    const state = body.agentState as { value: string | null; version: number } | undefined;
    if (state && state.version > row.agentStateVersion) {
        next.agentState = state.value;
        next.agentStateVersion = state.version;
    }
    const copy = [
        "active",
        "activeAt",
        "thinking",
        "pendingPermissionRequestCount",
        "pendingUserActionRequestCount",
        "lastViewedSessionSeq",
        "latestTurnStatus",
        "latestTurnStatusObservedAt",
        "latestReadyEventSeq",
        "latestReadyEventAt",
        "lastRuntimeIssue",
        "runtimeActivityActiveCount",
        "meaningfulActivityAt",
        "archivedAt",
        "runtimeActivityState",
    ] as const;
    for (const key of copy) {
        if (key in body) (next as Record<string, unknown>)[key] = body[key];
    }
    // The server keeps `thinking` only in the stored row (it is what the list returns) and pushes the turn status
    // instead, so derive it the same way here; without this a turn that starts or ends only shows after a reload.
    if (!("thinking" in body) && "latestTurnStatus" in body) {
        const turn = body.latestTurnStatus;
        if (turn === "in_progress") next.thinking = true;
        else if (turn === "completed" || turn === "cancelled" || turn === "failed") next.thinking = false;
    }
    return next;
}

/** Relative time like "now", "5m", "3h", "2d", or a date. */
export function relativeTime(at: number, now: number, locale?: string): string {
    const s = Math.max(0, Math.round((now - at) / 1000));
    if (s < 45) return "now";
    const m = Math.round(s / 60);
    if (m < 60) return `${m}m`;
    const h = Math.round(m / 60);
    if (h < 24) return `${h}h`;
    const d = Math.round(h / 24);
    if (d < 7) return `${d}d`;
    return new Date(at).toLocaleDateString(locale, { month: "short", day: "numeric" });
}

/** Where a session row in the list leads: the session, or back to the main view (the Hive, or the hint) when it is the one already open. */
export function sessionLinkTarget(pathname: string, id: string): string {
    return pathname.replace(/\/+$/, "") === `/s/${id}` ? "/" : `/s/${id}`;
}
