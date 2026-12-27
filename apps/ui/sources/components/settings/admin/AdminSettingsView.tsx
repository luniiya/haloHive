import * as React from 'react';
import { useUnistyles } from 'react-native-unistyles';

import {
    normalizeUsername,
    PASSWORD_MIN_LENGTH,
    USERNAME_MAX_LENGTH,
    USERNAME_MIN_LENGTH,
    type AdminServerInfo,
    type AdminSessionInfo,
    type AdminUser,
} from '@halohive/protocol';

import { useAuth } from '@/auth/context/AuthContext';
import {
    formatAuthSessionSubtitle,
    formatAuthSessionTitle,
    resolveAccountAuthErrorMessage,
    sortAuthSessions,
} from '@/components/settings/account/accountAuthModel';
import { Switch } from '@/components/ui/forms/Switch';
import { Icon } from '@/components/ui/icons/Icon';
import { Item } from '@/components/ui/lists/Item';
import { ItemGroup } from '@/components/ui/lists/ItemGroup';
import { ItemList } from '@/components/ui/lists/ItemList';
import { Modal } from '@/modal';
import {
    adminCreateUser,
    adminDeleteUser,
    adminGetServerInfo,
    adminGetSettings,
    adminListSessions,
    adminListUsers,
    adminResetUserPassword,
    adminRevokeSession,
    adminUpdateSettings,
    adminUpdateUser,
} from '@/sync/api/admin/apiAdmin';
import { t } from '@/text';

import { formatAdminUptime, formatAdminUserSubtitle, sortAdminUsers } from './adminModel';

type AdminData = Readonly<{
    server: AdminServerInfo;
    registrationOpen: boolean;
    users: AdminUser[];
    sessions: AdminSessionInfo[];
}>;

type LoadState =
    | Readonly<{ kind: 'loading' }>
    | Readonly<{ kind: 'error'; message: string }>
    | Readonly<{ kind: 'ready'; data: AdminData }>;

/** Server admin area: server facts, the sign-up switch, users, and every signed-in device. */
export const AdminSettingsView = React.memo(function AdminSettingsView() {
    const { theme } = useUnistyles();
    const auth = useAuth();
    const token = auth.credentials?.token ?? null;
    const [state, setState] = React.useState<LoadState>({ kind: 'loading' });
    const [busy, setBusy] = React.useState<string | null>(null);

    const load = React.useCallback(async () => {
        if (!token) return;
        try {
            const [server, settings, users, sessions] = await Promise.all([
                adminGetServerInfo(token),
                adminGetSettings(token),
                adminListUsers(token),
                adminListSessions(token),
            ]);
            setState({
                kind: 'ready',
                data: {
                    server,
                    registrationOpen: settings.registrationOpen,
                    users: sortAdminUsers(users),
                    sessions: sortAuthSessions(sessions),
                },
            });
        } catch (error) {
            setState({ kind: 'error', message: resolveAccountAuthErrorMessage(error) });
        }
    }, [token]);

    React.useEffect(() => {
        void load();
    }, [load]);

    const runBusy = async (key: string, fn: () => Promise<void>) => {
        if (busy || !token) return;
        setBusy(key);
        try {
            await fn();
            await load();
        } catch (error) {
            await Modal.alertAsync(t('common.error'), resolveAccountAuthErrorMessage(error));
        } finally {
            setBusy(null);
        }
    };

    if (state.kind === 'loading') {
        return (
            <ItemList testID="settings-admin">
                <ItemGroup>
                    <Item title={t('common.loading')} loading mode="info" showChevron={false} />
                </ItemGroup>
            </ItemList>
        );
    }
    if (state.kind === 'error') {
        return (
            <ItemList testID="settings-admin">
                <ItemGroup>
                    <Item testID="settings-admin-error" title={t('common.error')} subtitle={state.message} mode="info" showChevron={false} />
                    <Item testID="settings-admin-retry" title={t('common.retry')} onPress={() => void load()} />
                </ItemGroup>
            </ItemList>
        );
    }

    const { server, registrationOpen, users, sessions } = state.data;

    const toggleRegistration = (next: boolean) => runBusy('registration', async () => {
        await adminUpdateSettings(token!, { registrationOpen: next });
    });

    const addUser = () => runBusy('addUser', async () => {
        const username = await Modal.prompt(
            t('adminSettings.addUserTitle'),
            t('accountAuth.usernamePromptBody', { min: USERNAME_MIN_LENGTH, max: USERNAME_MAX_LENGTH }),
            { confirmText: t('common.continue') },
        );
        if (!username) return;
        if (normalizeUsername(username) === null) {
            await Modal.alertAsync(t('common.error'), t('authEntry.errorInvalidUsername', { min: USERNAME_MIN_LENGTH, max: USERNAME_MAX_LENGTH }));
            return;
        }
        const password = await Modal.prompt(
            t('adminSettings.addUserTitle'),
            t('adminSettings.addUserPasswordPrompt', { min: PASSWORD_MIN_LENGTH }),
            { inputType: 'secure-text', confirmText: t('adminSettings.addUserConfirm') },
        );
        if (!password) return;
        if (password.length < PASSWORD_MIN_LENGTH) {
            await Modal.alertAsync(t('common.error'), t('authEntry.errorWeakPassword', { min: PASSWORD_MIN_LENGTH }));
            return;
        }
        await adminCreateUser(token!, { username: username.trim(), password });
    });

    const resetPassword = (user: AdminUser) => runBusy(`user:${user.id}`, async () => {
        const password = await Modal.prompt(
            t('adminSettings.resetPasswordTitle'),
            t('adminSettings.resetPasswordBody', { username: user.username, min: PASSWORD_MIN_LENGTH }),
            { inputType: 'secure-text', confirmText: t('adminSettings.resetPasswordConfirm') },
        );
        if (!password) return;
        if (password.length < PASSWORD_MIN_LENGTH) {
            await Modal.alertAsync(t('common.error'), t('authEntry.errorWeakPassword', { min: PASSWORD_MIN_LENGTH }));
            return;
        }
        await adminResetUserPassword(token!, user.id, password);
    });

    const deleteUser = (user: AdminUser) => runBusy(`user:${user.id}`, async () => {
        const confirmed = await Modal.confirm(
            t('adminSettings.deleteUserTitle'),
            t('adminSettings.deleteUserBody', { username: user.username }),
            { confirmText: t('adminSettings.deleteUserConfirm'), destructive: true },
        );
        if (!confirmed) return;
        await adminDeleteUser(token!, user.id);
    });

    const openUser = (user: AdminUser) => {
        void Modal.alertAsync(`@${user.username}`, formatAdminUserSubtitle(user), [
            {
                text: user.isAdmin ? t('adminSettings.removeAdmin') : t('adminSettings.makeAdmin'),
                onPress: () => void runBusy(`user:${user.id}`, async () => {
                    await adminUpdateUser(token!, user.id, { isAdmin: !user.isAdmin });
                }),
            },
            {
                text: user.disabledAt ? t('adminSettings.enableUser') : t('adminSettings.disableUser'),
                onPress: () => void runBusy(`user:${user.id}`, async () => {
                    await adminUpdateUser(token!, user.id, { disabled: !user.disabledAt });
                }),
            },
            { text: t('adminSettings.resetPasswordTitle'), onPress: () => void resetPassword(user) },
            { text: t('adminSettings.deleteUserTitle'), style: 'destructive', onPress: () => void deleteUser(user) },
            { text: t('common.cancel'), style: 'cancel' },
        ]);
    };

    const revokeSession = (session: AdminSessionInfo) => runBusy(`session:${session.id}`, async () => {
        const confirmed = await Modal.confirm(
            t('accountAuth.revokeDeviceTitle'),
            t('adminSettings.revokeSessionBody', { device: formatAuthSessionTitle(session), username: session.username }),
            { confirmText: t('accountAuth.revokeDeviceConfirm'), destructive: true },
        );
        if (!confirmed) return;
        await adminRevokeSession(token!, session.id);
    });

    return (
        <ItemList testID="settings-admin">
            <ItemGroup title={t('adminSettings.serverTitle')}>
                <Item title={t('adminSettings.serverVersion')} detail={server.version} mode="info" showChevron={false} />
                <Item title={t('adminSettings.serverDatabase')} detail={server.dbEngine} mode="info" showChevron={false} />
                <Item title={t('adminSettings.serverUptime')} detail={formatAdminUptime(server.uptimeSec)} mode="info" showChevron={false} />
                <Item
                    testID="settings-admin-counts"
                    title={t('adminSettings.serverCounts')}
                    subtitle={t('adminSettings.serverCountsBody', {
                        users: server.counts.users,
                        machines: server.counts.machines,
                        sessions: server.counts.agentSessions,
                        online: server.counts.onlineDevices,
                    })}
                    mode="info"
                    showChevron={false}
                />
            </ItemGroup>

            <ItemGroup title={t('adminSettings.signUpTitle')} footer={t('adminSettings.signUpFooter')}>
                <Item
                    title={t('adminSettings.allowSignUps')}
                    subtitle={registrationOpen ? t('adminSettings.signUpsOpen') : t('adminSettings.signUpsClosed')}
                    loading={busy === 'registration'}
                    rightElement={
                        <Switch
                            testID="settings-admin-registration-switch"
                            value={registrationOpen}
                            onValueChange={(value) => void toggleRegistration(value)}
                            trackColor={{ false: theme.colors.switch.track.inactive, true: theme.colors.switch.track.active }}
                            thumbColor={registrationOpen ? theme.colors.switch.thumb.active : theme.colors.switch.thumb.inactive}
                        />
                    }
                    showChevron={false}
                />
            </ItemGroup>

            <ItemGroup title={t('adminSettings.usersTitle', { count: users.length })}>
                {users.map((user) => (
                    <Item
                        key={user.id}
                        testID={`settings-admin-user-${user.id}`}
                        title={user.displayName ? `${user.displayName} (@${user.username})` : `@${user.username}`}
                        subtitle={formatAdminUserSubtitle(user)}
                        icon={<Icon name={user.isAdmin ? 'shield-check' : 'user-circle'} size={29} color={theme.colors.text.secondary} />}
                        loading={busy === `user:${user.id}`}
                        onPress={() => openUser(user)}
                    />
                ))}
                <Item
                    testID="settings-admin-add-user"
                    title={t('adminSettings.addUserTitle')}
                    subtitle={t('adminSettings.addUserSubtitle')}
                    icon={<Icon name="user-plus" size={29} color={theme.colors.text.secondary} />}
                    loading={busy === 'addUser'}
                    onPress={addUser}
                />
            </ItemGroup>

            <ItemGroup title={t('adminSettings.devicesTitle', { count: sessions.length })} footer={t('adminSettings.devicesFooter')}>
                {sessions.map((session) => (
                    <Item
                        key={session.id}
                        testID={`settings-admin-session-${session.id}`}
                        title={`${formatAuthSessionTitle(session)} · @${session.username}`}
                        subtitle={formatAuthSessionSubtitle(session)}
                        icon={<Icon name={session.kind === 'cli' ? 'terminal' : 'globe'} size={29} color={theme.colors.text.secondary} />}
                        loading={busy === `session:${session.id}`}
                        mode={session.current ? 'info' : 'interactive'}
                        showChevron={false}
                        rightElement={session.current ? undefined : <Icon name="x" size={18} color={theme.colors.text.secondary} />}
                        onPress={session.current ? undefined : () => void revokeSession(session)}
                    />
                ))}
            </ItemGroup>
        </ItemList>
    );
});
