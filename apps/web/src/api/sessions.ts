import { api } from "./http";

/** A session row as /v2/sessions returns it. Only the fields the web app reads are typed. */
export type SessionRow = {
    id: string;
    seq: number;
    createdAt: number;
    updatedAt: number;
    meaningfulActivityAt?: number;
    active: boolean;
    activeAt: number;
    archivedAt: number | null;
    metadata: string | null;
    metadataVersion: number;
    agentState: string | null;
    agentStateVersion: number;
    thinking?: boolean;
    pendingPermissionRequestCount?: number;
    pendingUserActionRequestCount?: number;
    lastViewedSessionSeq?: number | null;
    latestTurnStatus?: string | null;
    latestTurnStatusObservedAt?: number | null;
    /** Message seq of the last finished turn; unseen while it is above `lastViewedSessionSeq`. */
    latestReadyEventSeq?: number | null;
    latestReadyEventAt?: number | null;
    lastRuntimeIssue?: { v?: number; scope?: string; status?: string; message?: string; source?: string; usageLimit?: { resetAtMs?: number | null } } | null;
    runtimeActivityActiveCount?: number;
    /** "active" while the agent is mid-turn ("idle"/"unknown" otherwise). */
    runtimeActivityState?: string | null;
};

export type StoredMessage = {
    id: string;
    seq: number;
    content: unknown;
    localId: string | null;
    messageRole?: string | null;
    createdAt: number;
    updatedAt: number;
};

/** A row of the server's pending queue: `deliveryState: "blocked"` means the agent stopped before taking it. */
export type ServerPending = {
    localId: string;
    messageRole?: string;
    content: unknown;
    status: string;
    deliveryState?: string;
    createdAt: number;
};

type SessionPage = { sessions: SessionRow[]; nextCursor: string | null; hasNext: boolean };

export const sessionsApi = {
    list: (cursor?: string) =>
        api<SessionPage>(`/v2/sessions?limit=100${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`),
    archived: (cursor?: string) =>
        api<SessionPage>(`/v2/sessions/archived?limit=50${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`),
    get: (id: string) => api<{ session: SessionRow }>(`/v2/sessions/${encodeURIComponent(id)}`),
    /** Newest first from the server; `beforeSeq` pages backwards. */
    messages: (id: string, opts: { beforeSeq?: number; afterSeq?: number; limit?: number } = {}) => {
        const q = new URLSearchParams({ limit: String(opts.limit ?? 200) });
        if (opts.beforeSeq !== undefined) q.set("beforeSeq", String(opts.beforeSeq));
        if (opts.afterSeq !== undefined) q.set("afterSeq", String(opts.afterSeq));
        return api<{ messages: StoredMessage[]; hasMore?: boolean; nextBeforeSeq?: number | null }>(
            `/v1/sessions/${encodeURIComponent(id)}/messages?${q}`,
        );
    },
    archive: (id: string) => api<{ success: true; archivedAt: number }>(`/v2/sessions/${encodeURIComponent(id)}/archive`, { method: "POST" }),
    unarchive: (id: string) => api<{ success: true; archivedAt: null }>(`/v2/sessions/${encodeURIComponent(id)}/unarchive`, { method: "POST" }),
    setReadState: (id: string, state: "read" | "unread") =>
        api<{ success: true; lastViewedSessionSeq: number | null }>(`/v2/sessions/${encodeURIComponent(id)}/read-state`, { body: { state } }),
    remove: (id: string) => api<{ success: true }>(`/v1/sessions/${encodeURIComponent(id)}`, { method: "DELETE" }),
    /** Messages waiting in the server queue (sent while the agent was busy or before it failed). */
    pending: (id: string) => api<{ pending: ServerPending[] }>(`/v2/sessions/${encodeURIComponent(id)}/pending`),
    /** Drops a message that sits in the server queue (e.g. blocked after the agent failed). */
    discardPending: (id: string, localId: string) =>
        api<unknown>(`/v2/sessions/${encodeURIComponent(id)}/pending/${encodeURIComponent(localId)}/discard`, { body: { reason: "user_discarded" } }),
    sendText: (id: string, text: string, localId: string, meta: Record<string, unknown>) =>
        api<{ didWrite: boolean; message: { id: string; seq: number; localId: string | null; createdAt: number } }>(
            `/v2/sessions/${encodeURIComponent(id)}/messages`,
            {
                body: {
                    localId,
                    content: {
                        t: "plain",
                        v: {
                            role: "user",
                            content: { type: "text", text },
                            meta,
                        },
                    },
                },
            },
        ),
};
