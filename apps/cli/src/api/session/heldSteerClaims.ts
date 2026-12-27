import type { PendingProviderAction } from '@halohive/protocol';

/**
 * A steer claim this runner handed to the provider that the provider has not read yet (Claude
 * reads queued input at its next tool boundary). Such claims must not hold back the next steer:
 * otherwise each message sent mid-turn reaches the agent one tool call after the previous one,
 * instead of all of them together at the next boundary.
 */
export type CanonicalClaimSummary = Readonly<{
    state: Readonly<{ unresolved: boolean }>;
    providerAction?: PendingProviderAction;
}>;

export function isHeldSteerClaim(params: Readonly<{
    claim: CanonicalClaimSummary;
    terminalOutcome: string | undefined;
    serverBlocked: boolean;
}>): boolean {
    return params.claim.providerAction === 'steer'
        && params.claim.state.unresolved === true
        && params.terminalOutcome !== 'accepted'
        && !params.serverBlocked;
}

export function collectHeldSteerClaimLocalIds(params: Readonly<{
    claims: ReadonlyMap<string, CanonicalClaimSummary>;
    terminalOutcomeByLocalId: ReadonlyMap<string, string>;
    serverBlockedLocalIds: ReadonlySet<string>;
}>): string[] {
    const held: string[] = [];
    for (const [localId, claim] of params.claims) {
        if (isHeldSteerClaim({
            claim,
            terminalOutcome: params.terminalOutcomeByLocalId.get(localId),
            serverBlocked: params.serverBlockedLocalIds.has(localId),
        })) held.push(localId);
    }
    return held;
}

/**
 * True when an open claim must stop further materialization. Held steer claims do not: the server
 * decides whether another steer may join them (only while the turn is still steerable).
 */
export function hasMaterializationBlockingClaim(params: Readonly<{
    claims: ReadonlyMap<string, CanonicalClaimSummary>;
    terminalOutcomeByLocalId: ReadonlyMap<string, string>;
    serverBlockedLocalIds: ReadonlySet<string>;
}>): boolean {
    for (const [localId, claim] of params.claims) {
        const terminalOutcome = params.terminalOutcomeByLocalId.get(localId);
        const serverBlocked = params.serverBlockedLocalIds.has(localId);
        if (isHeldSteerClaim({ claim, terminalOutcome, serverBlocked })) continue;
        if (terminalOutcome === 'accepted' || !serverBlocked) return true;
    }
    return false;
}
