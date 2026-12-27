/** Direct sessions: provider sessions (Claude, Codex, …) that live on a machine and were not started here. */

import type { RawMessage } from "@/transcript/transcriptModel";

export type DirectSource = { kind: string; [k: string]: unknown };
export type DirectProvider = { id: string; label: string; source: DirectSource };

/** Providers the daemon can list, with their default source (same defaults as the old app). */
export const DIRECT_PROVIDERS: DirectProvider[] = [
    { id: "claude", label: "Claude", source: { kind: "claudeConfig" } },
    { id: "codex", label: "Codex", source: { kind: "codexHome", home: "user" } },
    { id: "opencode", label: "OpenCode", source: { kind: "opencodeServer" } },
    { id: "pi", label: "Pi", source: { kind: "piAgentDir" } },
];

export type DirectCandidate = {
    remoteSessionId: string;
    title?: string;
    updatedAtMs: number;
    createdAtMs?: number;
    activity?: "running" | "active_recently" | "idle" | "unknown";
    archived?: boolean;
    details?: Record<string, unknown>;
};

export type DirectLink = { providerId: string; machineId: string; remoteSessionId: string; source: DirectSource };

/** The `directSessionV1` block of a session's metadata, or null for normal sessions. */
export function readDirectLink(meta: Record<string, unknown>): DirectLink | null {
    const l = meta.directSessionV1;
    if (!l || typeof l !== "object") return null;
    const r = l as Record<string, unknown>;
    const s = r.source;
    if (typeof r.providerId !== "string" || typeof r.machineId !== "string" || typeof r.remoteSessionId !== "string") return null;
    if (!s || typeof s !== "object" || typeof (s as DirectSource).kind !== "string") return null;
    return { providerId: r.providerId, machineId: r.machineId, remoteSessionId: r.remoteSessionId, source: s as DirectSource };
}

export function candidatePath(c: Pick<DirectCandidate, "details">): string | null {
    for (const k of ["cwd", "path"]) {
        const v = c.details?.[k];
        if (typeof v === "string" && v.trim()) return v.trim();
    }
    return null;
}

export const candidateTitle = (c: DirectCandidate) => (c.title?.trim() && c.title.trim() !== c.remoteSessionId ? c.title.trim() : null);

/** `daemon.directSessions.link.ensure` params for a picked candidate. */
export function linkRequest(machineId: string, provider: DirectProvider, c: DirectCandidate) {
    const path = candidatePath(c);
    const title = candidateTitle(c);
    return {
        machineId,
        providerId: provider.id,
        remoteSessionId: c.remoteSessionId,
        ...(title ? { titleHint: title } : {}),
        ...(c.createdAtMs !== undefined ? { sourceCreatedAtMs: c.createdAtMs } : {}),
        sourceUpdatedAtMs: c.updatedAtMs,
        ...(path ? { directoryHint: path } : {}),
        source: provider.source,
    };
}

export type DirectItem = { id: string; createdAtMs: number; raw: Record<string, unknown> };

/** Provider transcript items as plain messages the transcript model reads; seq follows time then arrival. */
export function directMessages(items: readonly DirectItem[]): RawMessage[] {
    const seen = new Set<string>();
    const out: (RawMessage & { at: number; i: number })[] = [];
    items.forEach((it, i) => {
        if (seen.has(it.id)) return;
        seen.add(it.id);
        out.push({ id: it.id, seq: 0, content: { t: "plain", v: it.raw }, at: it.createdAtMs, i });
    });
    out.sort((a, b) => a.at - b.at || a.i - b.i);
    return out.map(({ id, content }, n) => ({ id, seq: n + 1, content }));
}

/** Reads a direct RPC answer: `{ok:false, error}` becomes a thrown error. */
export function directResult<T extends object>(r: unknown): T {
    const v = r as { ok?: unknown; error?: unknown } | null;
    if (!v || v.ok !== true) throw new Error(typeof v?.error === "string" ? v.error : "failed");
    return v as T;
}
