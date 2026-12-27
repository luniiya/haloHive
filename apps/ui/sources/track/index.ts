import { tracking } from './tracking';

// Re-export tracking for direct access
export { tracking } from './tracking';

let trackingAnonymousUserId: string | null = null;
const trackingAnonymousUserIdListeners = new Set<() => void>();

function publishTrackingAnonymousUserIdChange() {
    trackingAnonymousUserIdListeners.forEach((listener) => listener());
}

/**
 * Initialize tracking with an anonymous user ID.
 * Should be called once during auth initialization.
 */
export function initializeTracking(anonymousUserId: string) {
    trackingAnonymousUserId = anonymousUserId;
    publishTrackingAnonymousUserIdChange();
    tracking?.identify(anonymousUserId, { name: anonymousUserId });
}

export function getTrackingAnonymousUserId(): string | null {
    return trackingAnonymousUserId;
}

export function subscribeTrackingAnonymousUserId(listener: () => void): () => void {
    trackingAnonymousUserIdListeners.add(listener);
    return () => trackingAnonymousUserIdListeners.delete(listener);
}

/**
 * Auth events
 */
export function trackAccountCreated() {
    tracking?.capture('account_created');
}

export function trackAccountRestored() {
    tracking?.capture('account_restored');
}

export function trackLogout() {
    trackingAnonymousUserId = null;
    publishTrackingAnonymousUserIdChange();
    tracking?.reset();
}

/**
 * Core user interactions
 */
export function trackConnectAttempt() {
    tracking?.capture('connect_attempt');
}

export function trackMessageSent() {
    tracking?.capture('message_sent');
}

export function trackVoiceRecording(action: 'start' | 'stop') {
    tracking?.capture('voice_recording', { action });
}

export function trackPermissionResponse(allowed: boolean) {
    tracking?.capture('permission_response', { allowed });
}

/**
 * What's New / Changelog events
 */
export function trackWhatsNewClicked() {
    tracking?.capture('whats_new_clicked');
}

/**
 * Friends feature events
 *
 * NOTE: We're measuring how interested people are in the friend feature as-is,
 * considering removing the tab to avoid confusion.
 */
export function trackFriendsSearch() {
    tracking?.capture('friends_search');
}

export function trackFriendsProfileView() {
    tracking?.capture('friends_profile_view');
}

export function trackFriendsConnect() {
    tracking?.capture('friends_connect');
}
