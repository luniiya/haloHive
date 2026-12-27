/** What the inbox shows: sessions waiting on you, failed turns, and finished turns you haven't looked at. */

import type { SessionRow } from "@/api/sessions";
import { activityAt } from "./sessionModel";

export type InboxReason = "needs-you" | "failed" | "ready";

const SKEW_MS = 1_000;
const seqOf = (v: number | null | undefined) => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.trunc(v)) : null);

/** A finished turn newer than what the user last viewed (same rule as the old app). */
export function hasUnseenCompletion(row: SessionRow): boolean {
    const viewed = seqOf(row.lastViewedSessionSeq) ?? 0;
    const ready = seqOf(row.latestReadyEventSeq);
    if (ready !== null) return ready > viewed;
    if (row.latestTurnStatus !== "completed") return false;
    const observed = seqOf(row.latestTurnStatusObservedAt);
    const activity = seqOf(row.meaningfulActivityAt);
    // activity after the completion means a new turn started
    if (observed !== null && activity !== null && activity > observed + SKEW_MS) return false;
    return row.seq > viewed;
}

const isWorking = (row: SessionRow) => row.thinking === true || row.runtimeActivityState === "active";

export function inboxReason(row: SessionRow): InboxReason | null {
    if (row.archivedAt != null) return null;
    if ((row.pendingPermissionRequestCount ?? 0) > 0 || (row.pendingUserActionRequestCount ?? 0) > 0) return "needs-you";
    if (isWorking(row)) return null;
    const unseen = hasUnseenCompletion(row);
    const issue = row.lastRuntimeIssue;
    if (row.latestTurnStatus === "failed" && issue?.v === 1 && issue.scope === "primary_session" && issue.status === "failed" && (row.active || unseen))
        return "failed";
    // work that is still reported as running is not finished
    if ((row.runtimeActivityActiveCount ?? 0) > 0 && row.runtimeActivityState !== "idle") return null;
    return unseen ? "ready" : null;
}

export type Inbox = Record<InboxReason, SessionRow[]> & { count: number };

/** Groups sessions by reason, newest activity first. */
export function buildInbox(rows: readonly SessionRow[]): Inbox {
    const out: Inbox = { "needs-you": [], failed: [], ready: [], count: 0 };
    for (const row of rows) {
        const reason = inboxReason(row);
        if (reason) out[reason].push(row);
    }
    for (const k of ["needs-you", "failed", "ready"] as const) out[k].sort((a, b) => activityAt(b) - activityAt(a));
    out.count = out["needs-you"].length + out.failed.length + out.ready.length;
    return out;
}

/** The read cursor to publish when the session is on screen, or null when it is already up to date. */
export function viewedCursor(row: SessionRow): number | null {
    return row.seq > (seqOf(row.lastViewedSessionSeq) ?? 0) ? row.seq : null;
}
