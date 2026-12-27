import type { SessionRow } from "@/api/sessions";
import { activityAt } from "./sessionModel";

/** Stopped sessions are archived after this long without activity (owner decision 2026-11-28). */
export const AUTO_ARCHIVE_AFTER_MS = 25 * 60 * 60 * 1000;

/** Stopped, unarchived, unpinned sessions idle for longer than the limit, and nothing waiting on you. */
export function staleSessions(rows: readonly SessionRow[], pinned: ReadonlySet<string>, now: number, after = AUTO_ARCHIVE_AFTER_MS): SessionRow[] {
    return rows.filter(
        (r) =>
            !r.active &&
            r.archivedAt == null &&
            !pinned.has(r.id) &&
            !(r.pendingPermissionRequestCount ?? 0) &&
            !(r.pendingUserActionRequestCount ?? 0) &&
            now - Math.max(activityAt(r), r.activeAt ?? 0) > after,
    );
}
