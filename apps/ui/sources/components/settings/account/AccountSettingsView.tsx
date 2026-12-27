import * as React from 'react';
import { useRouter } from 'expo-router';
import { useUnistyles } from 'react-native-unistyles';

import {
    normalizeUsername,
    PASSWORD_MIN_LENGTH,
    USERNAME_MAX_LENGTH,
    USERNAME_MIN_LENGTH,
    type AuthMeResponse,
    type AuthSessionInfo,
} from '@halohive/protocol';

import { useAuth } from '@/auth/context/AuthContext';
import { Switch } from '@/components/ui/forms/Switch';
import { Icon } from '@/components/ui/icons/Icon';
import { Item } from '@/components/ui/lists/Item';
import { ItemGroup } from '@/components/ui/lists/ItemGroup';
import { ItemList } from '@/components/ui/lists/ItemList';
import { Modal } from '@/modal';
import {
    changeOwnPassword,
    fetchAuthMe,
    listOwnAuthSessions,
    revokeOtherAuthSessions,
    revokeOwnAuthSession,
    updateOwnAccount,
} from '@/sync/api/auth/apiPasswordAuth';
import { useSettingMutable } from '@/sync/domains/state/storage';
import { t } from '@/text';

import {
    formatAuthSessionSubtitle,
    formatAuthSessionTitle,
    resolveAccountAuthErrorMessage,
    sortAuthSessions,
} from './accountAuthModel';

type LoadState<T> =
    | Readonly<{ kind: 'loading' }>
    | Readonly<{ kind: 'error'; message: string }>
    | Readonly<{ kind: 'ready'; value: T }>;

/**
 * Account settings for a username/password account: profile, password, signed-in devices
 * (AuthSessions) and sign out. Admins also get a link to the server admin area.
 */
export const AccountSettingsView = React.memo(function AccountSettingsView() {
    const { theme } = useUnistyles();
    const auth = useAuth();
    const router = useRouter();
    const token = auth.credentials?.token ?? null;
    const [analyticsOptOut, setAnalyticsOptOut] = useSettingMutable('analyticsOptOut');
    const [crashReportsOptOut, setCrashReportsOptOut] = useSettingMutable('crashReportsOptOut');

    const [me, setMe] = React.useState<LoadState<AuthMeResponse>>({ kind: 'loading' });
    const [sessions, setSessions] = React.useState<LoadState<AuthSessionInfo[]>>({ kind: 'loading' });
    const [busy, setBusy] = React.useState<string | null>(null);

    const reloadSessions = React.useCallback(async () => {
        if (!token) return;
        try {
            setSessions({ kind: 'ready', value: sortAuthSessions(await listOwnAuthSessions(token)) });
        } catch (error) {
            setSessions({ kind: 'error', message: resolveAccountAuthErrorMessage(error) });
        }
    }, [token]);

    React.useEffect(() => {
        if (!token) return;
        let cancelled = false;
        fetchAuthMe(token)
            .then((value) => {
                if (!cancelled) setMe({ kind: 'ready', value });
            })
            .catch((error) => {
                if (!cancelled) setMe({ kind: 'error', message: resolveAccountAuthErrorMessage(error) });
            });
        void reloadSessions();
        return () => {
            cancelled = true;
        };
    }, [token, reloadSessions]);

    const runBusy = async (key: string, fn: () => Promise<void>) => {
        if (busy) return;
        setBusy(key);
        try {
            await fn();
        } catch (error) {
            await Modal.alertAsync(t('common.error'), resolveAccountAuthErrorMessage(error));
        } finally {
            setBusy(null);
        }
    };

    const account = me.kind === 'ready' ? me.value : null;

    const editUsername = () => runBusy('username', async () => {
        if (!token || !account) return;
        const next = await Modal.prompt(
            t('accountAuth.usernameTitle'),
            t('accountAuth.usernamePromptBody', { min: USERNAME_MIN_LENGTH, max: USERNAME_MAX_LENGTH }),
            { defaultValue: account.username, confirmText: t('common.save') },
        );
        if (next === null || next.trim() === account.username) return;
        if (normalizeUsername(next) === null) {
            await Modal.alertAsync(t('common.error'), t('authEntry.errorInvalidUsername', { min: USERNAME_MIN_LENGTH, max: USERNAME_MAX_LENGTH }));
            return;
        }
        const updated = await updateOwnAccount(token, { username: next.trim() });
        setMe({ kind: 'ready', value: { ...account, ...updated } });
    });

    const editDisplayName = () => runBusy('displayName', async () => {
        if (!token || !account) return;
        const next = await Modal.prompt(
            t('accountAuth.displayNameTitle'),
            t('accountAuth.displayNamePromptBody'),
            { defaultValue: account.displayName ?? '', confirmText: t('common.save') },
        );
        if (next === null) return;
        const trimmed = next.trim();
        if (trimmed === (account.displayName ?? '')) return;
        const updated = await updateOwnAccount(token, { displayName: trimmed ? trimmed : null });
        setMe({ kind: 'ready', value: { ...account, ...updated } });
    });

    const changePassword = () => runBusy('password', async () => {
        if (!token) return;
        const currentPassword = await Modal.prompt(t('accountAuth.changePasswordTitle'), t('accountAuth.currentPasswordPrompt'), {
            inputType: 'secure-text',
            confirmText: t('common.continue'),
        });
        if (!currentPassword) return;
        const newPassword = await Modal.prompt(
            t('accountAuth.changePasswordTitle'),
            t('accountAuth.newPasswordPrompt', { min: PASSWORD_MIN_LENGTH }),
            { inputType: 'secure-text', confirmText: t('common.continue') },
        );
        if (!newPassword) return;
        if (newPassword.length < PASSWORD_MIN_LENGTH) {
            await Modal.alertAsync(t('common.error'), t('authEntry.errorWeakPassword', { min: PASSWORD_MIN_LENGTH }));
            return;
        }
        const confirmPassword = await Modal.prompt(t('accountAuth.changePasswordTitle'), t('accountAuth.confirmNewPasswordPrompt'), {
            inputType: 'secure-text',
            confirmText: t('common.save'),
        });
        if (confirmPassword === null) return;
        if (confirmPassword !== newPassword) {
            await Modal.alertAsync(t('common.error'), t('authEntry.errorPasswordMismatch'));
            return;
        }
        const result = await changeOwnPassword(token, { currentPassword, newPassword, signOutOthers: true });
        await Modal.alertAsync(
            t('accountAuth.passwordChangedTitle'),
            t('accountAuth.passwordChangedBody', { count: result.revokedSessionCount }),
        );
        await reloadSessions();
    });

    const revokeSession = (session: AuthSessionInfo) => runBusy(`revoke:${session.id}`, async () => {
        if (!token || session.current) return;
        const confirmed = await Modal.confirm(
            t('accountAuth.revokeDeviceTitle'),
            t('accountAuth.revokeDeviceBody', { device: formatAuthSessionTitle(session) }),
            { confirmText: t('accountAuth.revokeDeviceConfirm'), destructive: true },
        );
        if (!confirmed) return;
        await revokeOwnAuthSession(token, session.id);
        await reloadSessions();
    });

    const revokeOthers = () => runBusy('revokeOthers', async () => {
        if (!token) return;
        const confirmed = await Modal.confirm(
            t('accountAuth.signOutOthersTitle'),
            t('accountAuth.signOutOthersBody'),
            { confirmText: t('accountAuth.signOutOthersConfirm'), destructive: true },
        );
        if (!confirmed) return;
        await revokeOtherAuthSessions(token);
        await reloadSessions();
    });

    const handleLogout = async () => {
        const confirmed = await Modal.confirm(
            t('accountAuth.signOutTitle'),
            t('accountAuth.signOutBody'),
            { confirmText: t('accountAuth.signOutTitle'), destructive: true },
        );
        if (!confirmed) return;
        await auth.logout();
        router.replace('/');
    };

    const otherSessionCount = sessions.kind === 'ready' ? sessions.value.filter((s) => !s.current).length : 0;

    return (
        <ItemList testID="settings-account">
            <ItemGroup title={t('settingsAccount.profile')}>
                {me.kind === 'error' ? (
                    <Item testID="settings-account-me-error" title={t('common.error')} subtitle={me.message} mode="info" showChevron={false} />
                ) : (
                    <>
                        <Item
                            testID="settings-account-username"
                            title={t('accountAuth.usernameTitle')}
                            detail={account ? `@${account.username}` : undefined}
                            loading={me.kind === 'loading' || busy === 'username'}
                            icon={<Icon name="at" size={29} color={theme.colors.text.secondary} />}
                            onPress={editUsername}
                        />
                        <Item
                            testID="settings-account-display-name"
                            title={t('accountAuth.displayNameTitle')}
                            detail={account?.displayName ?? t('accountAuth.displayNameNotSet')}
                            loading={me.kind === 'loading' || busy === 'displayName'}
                            icon={<Icon name="user-circle" size={29} color={theme.colors.text.secondary} />}
                            onPress={editDisplayName}
                        />
                    </>
                )}
            </ItemGroup>

            <ItemGroup title={t('accountAuth.securityTitle')}>
                <Item
                    testID="settings-account-change-password"
                    title={t('accountAuth.changePasswordTitle')}
                    subtitle={t('accountAuth.changePasswordSubtitle')}
                    loading={busy === 'password'}
                    icon={<Icon name="key" size={29} color={theme.colors.text.secondary} />}
                    onPress={changePassword}
                />
            </ItemGroup>

            <ItemGroup title={t('accountAuth.devicesTitle')} footer={t('accountAuth.devicesFooter')}>
                {sessions.kind === 'loading' ? (
                    <Item title={t('common.loading')} loading mode="info" showChevron={false} />
                ) : sessions.kind === 'error' ? (
                    <Item testID="settings-account-sessions-error" title={t('common.error')} subtitle={sessions.message} mode="info" showChevron={false} />
                ) : (
                    sessions.value.map((session) => (
                        <Item
                            key={session.id}
                            testID={`settings-account-session-${session.id}`}
                            title={formatAuthSessionTitle(session)}
                            subtitle={formatAuthSessionSubtitle(session)}
                            icon={<Icon name={session.kind === 'cli' ? 'terminal' : 'globe'} size={29} color={theme.colors.text.secondary} />}
                            loading={busy === `revoke:${session.id}`}
                            mode={session.current ? 'info' : 'interactive'}
                            showChevron={false}
                            rightElement={session.current ? undefined : <Icon name="x" size={18} color={theme.colors.text.secondary} />}
                            onPress={session.current ? undefined : () => void revokeSession(session)}
                        />
                    ))
                )}
                {otherSessionCount > 0 ? (
                    <Item
                        testID="settings-account-sign-out-others"
                        title={t('accountAuth.signOutOthersTitle')}
                        loading={busy === 'revokeOthers'}
                        destructive
                        showChevron={false}
                        onPress={revokeOthers}
                    />
                ) : null}
            </ItemGroup>

            {account?.isAdmin ? (
                <ItemGroup title={t('accountAuth.adminTitle')}>
                    <Item
                        testID="settings-account-admin"
                        title={t('accountAuth.adminOpen')}
                        subtitle={t('accountAuth.adminOpenSubtitle')}
                        icon={<Icon name="shield-check" size={29} color={theme.colors.text.secondary} />}
                        onPress={() => router.push('/settings/admin')}
                    />
                </ItemGroup>
            ) : null}

            <ItemGroup title={t('settingsAccount.privacy')} footer={t('settingsAccount.privacyDescription')}>
                <Item
                    title={t('settingsAccount.analytics')}
                    subtitle={analyticsOptOut ? t('settingsAccount.analyticsDisabled') : t('settingsAccount.analyticsEnabled')}
                    rightElement={
                        <Switch
                            testID="settings-account-analytics-switch"
                            value={!analyticsOptOut}
                            onValueChange={(value) => setAnalyticsOptOut(!value)}
                            trackColor={{ false: theme.colors.switch.track.inactive, true: theme.colors.switch.track.active }}
                            thumbColor={!analyticsOptOut ? theme.colors.switch.thumb.active : theme.colors.switch.thumb.inactive}
                        />
                    }
                    showChevron={false}
                />
                <Item
                    title={t('settingsAccount.crashReports')}
                    subtitle={crashReportsOptOut ? t('settingsAccount.crashReportsDisabled') : t('settingsAccount.crashReportsEnabled')}
                    rightElement={
                        <Switch
                            testID="settings-account-crash-reports-switch"
                            value={!crashReportsOptOut}
                            onValueChange={(value) => setCrashReportsOptOut(!value)}
                            trackColor={{ false: theme.colors.switch.track.inactive, true: theme.colors.switch.track.active }}
                            thumbColor={!crashReportsOptOut ? theme.colors.switch.thumb.active : theme.colors.switch.thumb.inactive}
                        />
                    }
                    showChevron={false}
                />
            </ItemGroup>

            <ItemGroup>
                <Item
                    testID="settings-account-logout"
                    title={t('accountAuth.signOutTitle')}
                    subtitle={t('accountAuth.signOutSubtitle')}
                    icon={<Icon name="sign-out" size={29} color={theme.colors.state.danger.foreground} />}
                    destructive
                    onPress={handleLogout}
                />
            </ItemGroup>
        </ItemList>
    );
});
