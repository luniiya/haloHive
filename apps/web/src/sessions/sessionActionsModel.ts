/** Which actions the session menu offers, and the metadata change behind rename. */

import type { SessionRow } from "@/api/sessions";
import { shortenHome } from "./newSessionModel";

export type SessionAction = "rename" | "pin" | "unpin" | "tags" | "folder" | "info" | "share" | "stop" | "archive" | "unarchive" | "delete";

/**
 * Same rules as the old app: archive stops a running session first, so it is always offered
 * until archived; delete only once the session has stopped (the server keeps running ones).
 */
export function sessionActions(row: Pick<SessionRow, "active" | "archivedAt">, pinned = false): SessionAction[] {
    const out: SessionAction[] = ["rename"];
    // the list organization only applies to sessions that are in the list
    if (row.archivedAt == null) out.push(pinned ? "unpin" : "pin", "tags", "folder");
    out.push("info", "share");
    if (row.active) out.push("stop");
    out.push(row.archivedAt != null ? "unarchive" : "archive");
    if (!row.active) out.push("delete");
    return out;
}

/** Sets the session title (`metadata.summary`). An empty name clears it so the folder name shows again. */
export function withSummary(meta: Record<string, unknown>, text: string, now: number): Record<string, unknown> {
    const name = text.trim().replace(/\s+/g, " ").slice(0, 200);
    if (!name) {
        const { summary: _drop, ...rest } = meta;
        return rest;
    }
    return { ...meta, summary: { text: name, updatedAt: now } };
}

/** Command that reattaches to this session from a terminal. */
export const resumeCommand = (sessionId: string) => `hh resume ${sessionId}`;

export type InfoField = "sessionId" | "path" | "host" | "os" | "agent" | "cliVersion" | "processId" | "created" | "lastActive";
export type InfoRow = { field: InfoField; value: string | number; kind: "text" | "mono" | "time" };

const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);

/** The facts the info dialog lists, skipping ones the session never reported. */
export function infoRows(row: Pick<SessionRow, "id" | "createdAt" | "activeAt" | "updatedAt">, meta: Record<string, unknown>): InfoRow[] {
    const home = str(meta.homeDir);
    const path = str(meta.path);
    const shown = path && home && (path === home || path.startsWith(`${home}/`)) ? `~${path.slice(home.length)}` : path;
    const pid = typeof meta.hostPid === "number" ? meta.hostPid : null;
    const rows: (InfoRow | null)[] = [
        { field: "sessionId", value: row.id, kind: "mono" },
        shown ? { field: "path", value: shown, kind: "mono" } : null,
        str(meta.host) ? { field: "host", value: str(meta.host)!, kind: "text" } : null,
        str(meta.os) ? { field: "os", value: str(meta.os)!, kind: "text" } : null,
        str(meta.flavor) ? { field: "agent", value: str(meta.flavor)!, kind: "text" } : null,
        str(meta.version) ? { field: "cliVersion", value: str(meta.version)!, kind: "mono" } : null,
        pid !== null ? { field: "processId", value: pid, kind: "mono" } : null,
        { field: "created", value: row.createdAt, kind: "time" },
        { field: "lastActive", value: Math.max(row.activeAt || 0, row.updatedAt || 0), kind: "time" },
    ];
    return rows.filter((r): r is InfoRow => r !== null);
}

/** Query string that opens /new (or /automations/new) with this session's machine, folder and agent; null without a machine. */
export function setupQuery(meta: Record<string, unknown>): string | null {
    const machine = str(meta.machineId);
    if (!machine) return null;
    const q = new URLSearchParams({ machine });
    const path = str(meta.path);
    if (path) q.set("folder", shortenHome(path, str(meta.homeDir)));
    const agent = str(meta.flavor);
    if (agent) q.set("agent", agent);
    return q.toString();
}
