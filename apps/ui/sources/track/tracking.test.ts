import { describe, expect, it, vi } from 'vitest';

vi.mock('@/config', () => ({ config: {} }));
vi.mock('posthog-react-native', () => ({ default: class {} }));
vi.mock('@/sync/domains/features/featureBuildPolicy', () => ({
    getFeatureBuildPolicyDecision: () => 'allow',
}));

import { resolveTrackingTarget, tracking } from './tracking';

describe('resolveTrackingTarget', () => {
    it('has no default host: a key alone sends nothing', () => {
        expect(resolveTrackingTarget({ key: 'phc_x' })).toBeNull();
    });

    it('needs a key too', () => {
        expect(resolveTrackingTarget({ host: 'https://ph.example.com' })).toBeNull();
    });

    it('uses the owner key and host', () => {
        expect(resolveTrackingTarget({ key: ' k ', host: ' https://ph.example.com ' })).toEqual({
            key: 'k',
            host: 'https://ph.example.com',
        });
    });

    it('creates no client when unconfigured', () => {
        expect(tracking).toBeNull();
    });
});
