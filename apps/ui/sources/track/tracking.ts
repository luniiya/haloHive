import { config } from '@/config';
import PostHog from 'posthog-react-native';
import type { FeatureId } from '@halohive/protocol';
import { getFeatureBuildPolicyDecision } from '@/sync/domains/features/featureBuildPolicy';

const ANALYTICS_FEATURE_ID = 'app.analytics' as const satisfies FeatureId;

/**
 * Analytics are off unless the owner supplies BOTH their own PostHog key and host
 * (EXPO_PUBLIC_POSTHOG_KEY and EXPO_PUBLIC_POSTHOG_HOST). There is no default key or host,
 * so a build without them never sends anything anywhere.
 */
export function resolveTrackingTarget(input: Readonly<{
    key?: string | null;
    host?: string | null;
}>): { key: string; host: string } | null {
    const key = String(input.key ?? '').trim();
    const host = String(input.host ?? '').trim();
    if (!key || !host) return null;
    return { key, host };
}

const target = resolveTrackingTarget({ key: config.postHogKey, host: config.postHogHost });

export const tracking = (target && getFeatureBuildPolicyDecision(ANALYTICS_FEATURE_ID) !== 'deny') ? new PostHog(target.key, {
    host: target.host,
    captureAppLifecycleEvents: true,
}) : null;
