import * as React from 'react';


import { storage, useLocalSetting } from '@/sync/domains/state/storage';
import { getActiveViewingSessionId } from '@/sync/domains/session/activeViewingSession';
import { getActiveServerUrl } from '@/sync/domains/server/serverProfiles';
import { getActiveServerAccountScope } from '@/sync/domains/scope/activeServerAccountScope';
import { isHostActivelyViewed } from '@/utils/runtime/isRuntimeActive';
import { fireAndForget } from '@/utils/system/fireAndForget';

import { buildActivityLocalNotificationContent } from '../buildActivityLocalNotificationContent';
import { resolveForegroundNotificationBehavior, type ForegroundNotificationBehavior } from '../resolveForegroundNotificationBehavior';
import { sendWebLocalNotification } from '../channels/sendWebLocalNotification';
import { subscribeActivityLocalNotifications, type ActivityLocalNotificationEvent } from './activityLocalNotificationBus';
import { navigateToLocalNotificationSession } from './navigateToLocalNotificationSession';

type ActivityLocalNotificationSettings = Readonly<{
    localNotificationsEnabled: boolean;
    localNotificationsShowReady: boolean;
    localNotificationsShowReadyMessageText: boolean;
    localNotificationsShowRequestMessageText: boolean;
    localNotificationsShowPendingPermissionRequests: boolean;
    localNotificationsShowPendingUserActionRequests: boolean;
}>;

function useActivityLocalNotificationSettings(): ActivityLocalNotificationSettings {
    const localNotificationsEnabled = useLocalSetting('localNotificationsEnabled');
    const localNotificationsShowReady = useLocalSetting('localNotificationsShowReady');
    const localNotificationsShowReadyMessageText = useLocalSetting('localNotificationsShowReadyMessageText');
    const localNotificationsShowRequestMessageText = useLocalSetting('localNotificationsShowRequestMessageText');
    const localNotificationsShowPendingPermissionRequests = useLocalSetting('localNotificationsShowPendingPermissionRequests');
    const localNotificationsShowPendingUserActionRequests = useLocalSetting('localNotificationsShowPendingUserActionRequests');

    return React.useMemo(
        () => ({
            localNotificationsEnabled,
            localNotificationsShowReady,
            localNotificationsShowReadyMessageText,
            localNotificationsShowRequestMessageText,
            localNotificationsShowPendingPermissionRequests,
            localNotificationsShowPendingUserActionRequests,
        }),
        [
            localNotificationsEnabled,
            localNotificationsShowPendingPermissionRequests,
            localNotificationsShowPendingUserActionRequests,
            localNotificationsShowReady,
            localNotificationsShowReadyMessageText,
            localNotificationsShowRequestMessageText,
        ],
    );
}

function shouldNotifyForEvent(
    localSettings: ActivityLocalNotificationSettings,
    event: ActivityLocalNotificationEvent,
): boolean {
    if (localSettings.localNotificationsEnabled === false) {
        return false;
    }

    if (event.kind === 'ready') {
        return localSettings.localNotificationsShowReady !== false;
    }

    if (event.requestKind === 'permission') {
        return localSettings.localNotificationsShowPendingPermissionRequests !== false;
    }

    return localSettings.localNotificationsShowPendingUserActionRequests !== false;
}

function shouldSuppressSameSessionNotification(event: ActivityLocalNotificationEvent): boolean {
    if (getActiveViewingSessionId() !== event.sessionId) {
        return false;
    }

    // A browser tab can keep a session open while the person works elsewhere.
    return isHostActivelyViewed();
}

/**
 * Every open tab delivers the same event, and the browser replaces a notification with the same
 * tag, so an event-scoped tag shows one notification per event without merging distinct events.
 */
function resolveWebNotificationTag(event: ActivityLocalNotificationEvent): string | undefined {
    if (event.kind === 'agent-request') {
        return `halohive:${event.sessionId}:request:${event.occurrenceId ?? event.requestId}`;
    }

    if (event.readyEventSeq !== undefined) {
        return `halohive:${event.sessionId}:ready:seq:${event.readyEventSeq}`;
    }
    const lastMessageId = event.messages?.at(-1)?.id;
    return lastMessageId ? `halohive:${event.sessionId}:ready:${lastMessageId}` : undefined;
}

/** The in-app choice applies while someone is using this browser tab. */
function resolveDocumentHostForegroundBehavior(): ForegroundNotificationBehavior {
    if (!isHostActivelyViewed()) {
        return 'full';
    }
    const state = storage.getState();
    return resolveForegroundNotificationBehavior({
        localSettings: state.localSettings,
        accountSettings: state.settings,
    });
}

export function ActivityLocalNotificationRuntime(): React.ReactElement | null {
    const localSettings = useActivityLocalNotificationSettings();

    React.useEffect(() => {
        return subscribeActivityLocalNotifications((event) => {
            if (!shouldNotifyForEvent(localSettings, event)) {
                return;
            }

            if (shouldSuppressSameSessionNotification(event)) {
                return;
            }

            const foregroundBehavior = resolveDocumentHostForegroundBehavior();
            if (foregroundBehavior === 'off') {
                return;
            }

            const session = storage.getState().sessions[event.sessionId];
            const notification = buildActivityLocalNotificationContent({
                event,
                session,
                serverUrl: getActiveServerUrl(),
                accountId: getActiveServerAccountScope()?.accountId,
                includeReadyMessageText: localSettings.localNotificationsShowReadyMessageText !== false,
                includeRequestMessageText: localSettings.localNotificationsShowRequestMessageText !== false,
            });

            fireAndForget(sendWebLocalNotification({
                title: notification.title,
                body: notification.body,
                tag: resolveWebNotificationTag(event),
                silent: foregroundBehavior === 'silent',
                onClick: () => {
                    fireAndForget(navigateToLocalNotificationSession(notification.data, () => false), { tag: 'notificationSessionNavigation' });
                },
            }), { tag: 'ActivityLocalNotificationRuntime.sendWebLocalNotification' });
        });
    }, [localSettings]);

    return null;
}
