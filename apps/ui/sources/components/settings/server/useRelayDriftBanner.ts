import * as React from 'react';

import { upsertActivateAndSwitchServer } from '@/sync/domains/server/activeServerSwitch';
import { useAuth } from '@/auth/context/AuthContext';
import { Modal } from '@/modal';
import { t } from '@/text';
import type { RelayDriftBanner } from './relayDriftTypes';
import { useRelayDriftSummary } from './useRelayDriftSummary';

/**
 * The drift summary as a banner. The web app cannot reconfigure a machine's daemon itself, so the
 * repair action is shown disabled with a hint; switching the app to the daemon's relay stays
 * available as the secondary action.
 */
export function useRelayDriftBanner(): RelayDriftBanner | null {
    const auth = useAuth();
    const summary = useRelayDriftSummary();

    const switchToServerUrl = React.useCallback(async (serverUrl: string) => {
        const normalized = String(serverUrl ?? '').trim();
        if (!normalized) {
            return;
        }
        try {
            await upsertActivateAndSwitchServer({
                serverUrl: normalized,
                source: 'url',
                scope: 'device',
                refreshAuth: auth.refreshFromActiveServer,
            });
        } catch (error) {
            const message = error instanceof Error ? error.message.trim() : '';
            Modal.alert(t('common.error'), message || t('server.failedToConnectToServer'));
        }
    }, [auth]);

    return React.useMemo(() => {
        if (!summary) {
            return null;
        }
        const daemonRelayUrl = summary.daemonRelayUrl;
        return {
            kind: 'warning',
            title: summary.title,
            description: summary.description,
            actionLabel: summary.actionLabel,
            actionDisabled: true,
            actionHint: t('settings.systemTaskBridgeUnavailable'),
            onPress: () => {},
            ...(daemonRelayUrl
                ? {
                    secondaryActionLabel: t('server.switchToServer'),
                    onSecondaryPress: () => switchToServerUrl(daemonRelayUrl),
                }
                : {}),
        } satisfies RelayDriftBanner;
    }, [summary, switchToServerUrl]);
}
