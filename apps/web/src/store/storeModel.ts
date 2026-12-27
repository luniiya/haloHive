import type { MachineRow } from "@/api/machines";
import { readDisplayText, readFileChips, type FileChip, type UploadedFile } from "@/sessions/attachmentsModel";
import type { ServerPending, SessionRow, StoredMessage } from "@/api/sessions";
import type { EphemeralEvent, UpdateBody } from "@/api/socket";
import { applySessionUpdate } from "@/sessions/sessionModel";
import { isTurnFailure, mergeMessages } from "@/transcript/transcriptModel";

// Only the active sender advances this checkpoint. The UI reads the separate display chips.
export type SendProgress = {
    remaining: readonly File[];
    uploaded: UploadedFile[];
    interrupt?: boolean;
    payload?: { text: string; meta: Record<string, unknown>; requestedAction?: unknown };
    useHttp?: boolean;
};

/** `notDelivered`: the agent failed before it took the message (it sits blocked in the server queue). */
export type PendingSend = { localId: string; text: string; createdAt: number; failed: boolean; notDelivered?: boolean; error?: string; sending?: boolean; progress?: SendProgress; files?: FileChip[] };

export type TranscriptState = {
    messages: StoredMessage[];
    loaded: boolean;
    hasOlder: boolean;
    loadingOlder: boolean;
    pending: PendingSend[];
};

export const emptyTranscript = (): TranscriptState => ({ messages: [], loaded: false, hasOlder: false, loadingOlder: false, pending: [] });

export type Data = {
    sessions: Record<string, SessionRow>;
    transcripts: Record<string, TranscriptState>;
};

export type UpdateResult = Data & {
    /** Session ids we heard about but do not hold a row for: fetch them. */
    fetchSessions: string[];
};

const sidOf = (body: UpdateBody) => (typeof body.sid === "string" ? body.sid : typeof body.id === "string" ? body.id : null);

/** Applies one socket `update` body. Unknown types leave the data untouched. */
export function applyUpdate(data: Data, body: UpdateBody): UpdateResult {
    const sid = sidOf(body);
    const out: UpdateResult = { ...data, fetchSessions: [] };
    if (!sid) return out;

    switch (body.t) {
        case "new-session": {
            const { t: _t, sid: _sid, dataEncryptionKey: _k, ...rest } = body;
            const prev = data.sessions[sid];
            const row = { archivedAt: null, ...(prev ?? {}), ...rest, id: sid } as unknown as SessionRow;
            out.sessions = { ...data.sessions, [sid]: row };
            return out;
        }
        case "update-session": {
            const row = data.sessions[sid];
            if (!row) {
                out.fetchSessions = [sid];
                return out;
            }
            out.sessions = { ...data.sessions, [sid]: applySessionUpdate(row, body) };
            return out;
        }
        case "delete-session": {
            const { [sid]: _gone, ...sessions } = data.sessions;
            const { [sid]: _t, ...transcripts } = data.transcripts;
            out.sessions = sessions;
            out.transcripts = transcripts;
            return out;
        }
        case "new-message":
        case "message-updated": {
            const message = body.message as StoredMessage | undefined;
            if (!message) return out;
            const row = data.sessions[sid];
            if (row) {
                out.sessions = { ...data.sessions, [sid]: { ...row, seq: Math.max(row.seq, message.seq), updatedAt: Math.max(row.updatedAt, message.updatedAt ?? 0) } };
            } else {
                out.fetchSessions = [sid];
            }
            const tr = data.transcripts[sid];
            if (tr?.loaded) {
                out.transcripts = {
                    ...data.transcripts,
                    [sid]: {
                        ...tr,
                        messages: mergeMessages(tr.messages, [message]),
                        pending: settlePending(tr.pending, message),
                    },
                };
            }
            return out;
        }
        default:
            return out;
    }
}

/** Applies an `activity` ephemeral (online state and the thinking flag). */
export function applyEphemeral(sessions: Record<string, SessionRow>, e: EphemeralEvent): Record<string, SessionRow> {
    if (e.type !== "activity" || typeof e.id !== "string") return sessions;
    const row = sessions[e.id];
    if (!row) return sessions;
    const next: SessionRow = { ...row };
    if (typeof e.active === "boolean") next.active = e.active;
    if (typeof e.activeAt === "number") next.activeAt = e.activeAt;
    if (typeof e.thinking === "boolean") next.thinking = e.thinking;
    if (next.active === row.active && next.activeAt === row.activeAt && next.thinking === row.thinking) return sessions;
    return { ...sessions, [e.id]: next };
}

/** Lowest seq we hold, for paging backwards. */
export const oldestSeq = (messages: readonly StoredMessage[]) => (messages.length ? Math.min(...messages.map((m) => m.seq)) : undefined);
export const newestSeq = (messages: readonly StoredMessage[]) => (messages.length ? Math.max(...messages.map((m) => m.seq)) : undefined);

/** Live machine presence: `machine-activity {id, active, activeAt}` and `machine-status {machineId, online}`. */
export function applyMachineEphemeral(machines: MachineRow[] | null, e: EphemeralEvent): MachineRow[] | null {
    if (!machines) return machines;
    const id = e.type === "machine-activity" ? e.id : e.type === "machine-status" ? e.machineId : undefined;
    const active = e.type === "machine-activity" ? e.active : e.online;
    if (typeof id !== "string" || typeof active !== "boolean") return machines;
    const i = machines.findIndex((x) => x.id === id);
    const cur = machines[i];
    if (!cur) return machines;
    const activeAt = typeof e.activeAt === "number" ? e.activeAt : typeof e.timestamp === "number" ? e.timestamp : cur.activeAt;
    if (cur.active === active && cur.activeAt >= activeAt) return machines;
    const next = machines.slice();
    next[i] = { ...cur, active, activeAt: Math.max(cur.activeAt, activeAt) };
    return next;
}

/** An echo settles its own pending entry; a failed turn means the ones still waiting never reached the agent. */
export function settlePending(pending: PendingSend[], message: StoredMessage): PendingSend[] {
    if (message.localId) return pending.filter((p) => p.localId !== message.localId);
    if (!isTurnFailure(message.content) || !pending.some((p) => !p.failed)) return pending;
    return pending.map((p) => (p.failed || p.sending ? p : { ...p, failed: true, notDelivered: true }));
}

const pendingPayload = (content: unknown) => {
    const v = (content as { v?: { meta?: Record<string, unknown>; role?: unknown; content?: { text?: unknown } } } | null)?.v;
    return v?.role === "user" && typeof v.content?.text === "string" ? { text: v.content.text, meta: v.meta ?? {} } : null;
};

/**
 * Adds the server's queued messages to the local pending list, so a message sent while the agent was busy
 * still shows after a reload (the local list lives only in memory). Blocked ones are marked not delivered.
 * Rows already in the transcript are skipped.
 */
export function mergeServerPending(local: PendingSend[], server: readonly ServerPending[], messages: readonly StoredMessage[] = []): PendingSend[] {
    const byId = new Map(local.map((p) => [p.localId, p]));
    // a row can be delivered (and in the transcript) by the time the queue answer arrives
    const delivered = new Set(messages.map((m) => m.localId).filter(Boolean));
    for (const row of server) {
        if (row.status !== "queued" || delivered.has(row.localId)) continue;
        const blocked = row.deliveryState === "blocked";
        const have = byId.get(row.localId);
        if (have) {
            if (blocked && !have.notDelivered) byId.set(row.localId, { ...have, failed: true, notDelivered: true });
            continue;
        }
        const payload = pendingPayload(row.content);
        if (!payload) continue;
        const text = readDisplayText(payload.text, payload.meta);
        const files = readFileChips(payload.meta);
        const progress = { remaining: [], uploaded: [], payload };
        byId.set(row.localId, { localId: row.localId, text, progress, ...(files.length ? { files } : {}), createdAt: row.createdAt, failed: blocked, ...(blocked ? { notDelivered: true } : {}) });
    }
    return [...byId.values()].sort((a, b) => a.createdAt - b.createdAt);
}
