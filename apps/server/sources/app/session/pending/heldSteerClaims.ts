/**
 * Several messages sent while the agent works must all reach it at the same tool boundary, not one
 * per tool call. A steer claim stays `delivering` until the provider echoes it (the agent reads it
 * at its next tool boundary), and the materializer used to rejoin that open claim before claiming
 * anything else, so the second message could only be claimed after the first was consumed.
 *
 * The runner now reports the steer claims it already holds (handed to the provider, not yet
 * accepted). While the turn is steerable those are not rejoined, so the next steer row can be
 * claimed right away and every queued message lands in the provider's input together.
 */

export const HELD_STEER_CLAIM_LOCAL_IDS_MAX = 64;

/** Parses the runner's `heldSteerClaimLocalIds` field. Anything malformed counts as "none held". */
export function readHeldSteerClaimLocalIds(value: unknown): string[] {
    if (!Array.isArray(value)) return [];
    const ids: string[] = [];
    for (const entry of value) {
        if (typeof entry !== "string") continue;
        const trimmed = entry.trim();
        if (!trimmed || trimmed.length > 256 || ids.includes(trimmed)) continue;
        ids.push(trimmed);
        if (ids.length >= HELD_STEER_CLAIM_LOCAL_IDS_MAX) break;
    }
    return ids;
}

export type DeliveringClaimRow = Readonly<{ localId: string; providerAction: string | null }>;

export type RejoinSelection<T extends DeliveringClaimRow> = Readonly<{
    /** The open claim to hand back to the runner again, or null to go on and claim a new row. */
    rejoin: T | null;
    /** True when open steer claims are still in flight, so only another steer may be claimed. */
    heldSteerInFlight: boolean;
}>;

/**
 * Picks which `delivering` row (in queue order) must be rejoined. Held steer claims are skipped only
 * while the turn is steerable; otherwise the old one-open-claim rule applies unchanged.
 */
export function selectDeliveringClaimToRejoin<T extends DeliveringClaimRow>(params: Readonly<{
    delivering: readonly T[];
    heldSteerClaimLocalIds: readonly string[];
    foregroundState: string;
}>): RejoinSelection<T> {
    const first = params.delivering[0] ?? null;
    if (!first) return { rejoin: null, heldSteerInFlight: false };
    if (params.foregroundState !== "active_steerable" || params.heldSteerClaimLocalIds.length === 0) {
        return { rejoin: first, heldSteerInFlight: false };
    }
    const held = new Set(params.heldSteerClaimLocalIds);
    const unheld = params.delivering.find((row) => !(row.providerAction === "steer" && held.has(row.localId)));
    if (unheld) return { rejoin: unheld, heldSteerInFlight: false };
    return { rejoin: null, heldSteerInFlight: true };
}
