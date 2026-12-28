import type { SessionRow } from "@/api/sessions";
import type { PlanMeter, SubscriptionTile } from "./usageModel";

const WEEK = 7 * 24 * 60 * 60_000;
type Session = Pick<SessionRow, "id" | "active" | "archivedAt" | "latestTurnStatus" | "thinking" | "runtimeActivityState" | "lastRuntimeIssue">;

export function atLimit(meter: PlanMeter, now: number) {
    return Number.isFinite(meter.remainingPct) && meter.remainingPct <= 2 && (meter.resetAt === null || meter.resetAt > now);
}

export function usageSignals(tiles: readonly SubscriptionTile[], sessions: readonly Session[], now: number) {
    let weekly = 0;
    let behind = 0;
    const limits: [string, string, number | null][] = [];
    for (const tile of tiles) {
        const weeks = [];
        for (const meter of tile.meters) {
            const { remainingPct, resetAt, windowMs } = meter;
            if (atLimit(meter, now)) limits.push([tile.id, meter.id, resetAt]);
            if (!Number.isFinite(remainingPct) || resetAt === null || resetAt <= now) continue;
            if (windowMs === WEEK && resetAt <= now + WEEK) {
                const elapsed = ((WEEK - (resetAt - now)) * 100) / WEEK;
                const used = 100 - remainingPct;
                weeks.push({ id: meter.id, behind: elapsed >= 35 && used < 70 && elapsed - used >= 20 });
            }
        }

        // One vote per subscription. Prefer the overall pool to model-specific sublimits.
        if (!weeks.length) continue;
        weekly++;
        const overall = weeks.find((m) => m.id === "seven_day");
        if (overall?.behind ?? weeks.every((m) => m.behind)) behind++;
    }

    for (const row of sessions) {
        const issue = row.lastRuntimeIssue;
        if (!row.active || row.archivedAt != null || row.thinking || row.runtimeActivityState === "active") continue;
        if (row.latestTurnStatus !== "failed" || issue?.scope !== "primary_session" || issue.status !== "failed" || issue.source !== "usage_limit") continue;
        const reset = issue.usageLimit?.resetAtMs;
        if (reset == null || reset > now) limits.push([row.id, "session", reset ?? null]);
    }

    return { exhausted: limits.length > 0, underused7d: behind * 2 > weekly, limits };
}
