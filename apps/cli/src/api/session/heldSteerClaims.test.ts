import { describe, expect, it } from 'vitest';

import {
    collectHeldSteerClaimLocalIds,
    hasMaterializationBlockingClaim,
    type CanonicalClaimSummary,
} from './heldSteerClaims';

const openSteer: CanonicalClaimSummary = { state: { unresolved: true }, providerAction: 'steer' };
const openSend: CanonicalClaimSummary = { state: { unresolved: true }, providerAction: 'send' };

function input(claims: Record<string, CanonicalClaimSummary>, opts: {
    accepted?: string[];
    blocked?: string[];
} = {}) {
    return {
        claims: new Map(Object.entries(claims)),
        terminalOutcomeByLocalId: new Map((opts.accepted ?? []).map((id) => [id, 'accepted'])),
        serverBlockedLocalIds: new Set(opts.blocked ?? []),
    };
}

describe('held steer claims', () => {
    it('an unread steer does not hold back the next message, so all queued steers go out together', () => {
        const state = input({ a: openSteer, b: openSteer });
        expect(hasMaterializationBlockingClaim(state)).toBe(false);
        expect(collectHeldSteerClaimLocalIds(state)).toEqual(['a', 'b']);
    });

    it('a new-turn send still blocks until it settles', () => {
        const state = input({ a: openSteer, c: openSend });
        expect(hasMaterializationBlockingClaim(state)).toBe(true);
        expect(collectHeldSteerClaimLocalIds(state)).toEqual(['a']);
    });

    it('an accepted steer that is still settling blocks and is not reported as held', () => {
        const state = input({ a: openSteer }, { accepted: ['a'] });
        expect(hasMaterializationBlockingClaim(state)).toBe(true);
        expect(collectHeldSteerClaimLocalIds(state)).toEqual([]);
    });

    it('a server-blocked claim neither blocks nor counts as held', () => {
        const state = input({ a: openSteer }, { blocked: ['a'] });
        expect(hasMaterializationBlockingClaim(state)).toBe(false);
        expect(collectHeldSteerClaimLocalIds(state)).toEqual([]);
    });
});
