import type { Agent, OfficeSession } from "./agentsModel";

export type Dismissals = Map<string, number>;
export const dismissalKey = (agent: Agent) => agent.sessionId ?? agent.lastSessionId ?? agent.id;

export function parseDismissals(raw: string | null): Dismissals {
    try {
        const entries: unknown = JSON.parse(raw ?? "[]");
        if (Array.isArray(entries)) return new Map(entries.filter((pair) =>
            Array.isArray(pair) && typeof pair[0] === "string" && Number.isFinite(pair[1])));
    } catch { /* Ignore damaged local state. */ }
    return new Map();
}

// A still-open session may be returned on every poll. Wait for fresh activity.
export function remainingDismissals(saved: Dismissals, sessions: readonly OfficeSession[]): Dismissals {
    const next = new Map(saved);
    for (const session of sessions) {
        const at = saved.get(session.id);
        if (at !== undefined && session.busy && (session.quietSince ?? 0) > at) next.delete(session.id);
    }
    return next;
}
