import { describe, expect, it } from 'vitest';

import { isPublicRouteForUnauthenticated } from './authRouting';

describe('isPublicRouteForUnauthenticated', () => {
    it('allows the sign-in home, device approval, server config and public shares', () => {
        expect(isPublicRouteForUnauthenticated([])).toBe(true);
        expect(isPublicRouteForUnauthenticated(['(app)', 'index'])).toBe(true);
        expect(isPublicRouteForUnauthenticated(['(app)', 'device'])).toBe(true);
        expect(isPublicRouteForUnauthenticated(['(app)', 'server'])).toBe(true);
        expect(isPublicRouteForUnauthenticated(['(app)', 'settings', 'server'])).toBe(true);
        expect(isPublicRouteForUnauthenticated(['(app)', 'share', 'abc'])).toBe(true);
    });

    it('blocks app screens and the removed key-login routes', () => {
        for (const first of ['session', 'settings', 'terminal', 'restore', 'oauth', 'mtls', 'setup', 'account']) {
            expect(isPublicRouteForUnauthenticated(['(app)', first])).toBe(false);
        }
    });
});
