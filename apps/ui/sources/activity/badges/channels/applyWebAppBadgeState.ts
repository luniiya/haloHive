import type { ActivityBadgeState } from '../activityBadgeState';

type BadgingNavigator = Readonly<{
    setAppBadge?: (contents?: number) => Promise<void>;
    clearAppBadge?: () => Promise<void>;
}>;

/**
 * Mirrors the activity badge onto the installed PWA icon through the Badging API.
 * Browsers without the API (or a tab that is not installed) simply ignore it.
 */
export async function applyWebAppBadgeState(
    state: ActivityBadgeState,
    nav: BadgingNavigator | undefined = typeof navigator === 'undefined' ? undefined : (navigator as unknown as BadgingNavigator),
): Promise<void> {
    if (!nav || typeof nav.setAppBadge !== 'function') return;
    try {
        if (state.count > 0) {
            await nav.setAppBadge(state.count);
        } else if (state.showNonNumericDot) {
            await nav.setAppBadge();
        } else if (typeof nav.clearAppBadge === 'function') {
            await nav.clearAppBadge();
        } else {
            await nav.setAppBadge(0);
        }
    } catch {
        // Permission or platform refusal is not actionable; the in-app badges still show.
    }
}
