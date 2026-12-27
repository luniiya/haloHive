import type { AdminUser } from '@halohive/protocol';

import { t } from '@/text';

/** Admins first, then enabled users, then by username. */
export function sortAdminUsers(users: readonly AdminUser[]): AdminUser[] {
    return [...users].sort((a, b) => {
        if (a.isAdmin !== b.isAdmin) return a.isAdmin ? -1 : 1;
        const aDisabled = a.disabledAt !== null;
        const bDisabled = b.disabledAt !== null;
        if (aDisabled !== bDisabled) return aDisabled ? 1 : -1;
        return a.username.localeCompare(b.username);
    });
}

/** "Admin · 2 devices · last active ..." style summary for a user row. */
export function formatAdminUserSubtitle(
    user: Pick<AdminUser, 'isAdmin' | 'disabledAt' | 'deviceCount' | 'machineCount' | 'lastSeenAt'>,
    formatDate: (ms: number) => string = (ms) => new Date(ms).toLocaleString(),
): string {
    const parts: string[] = [];
    if (user.disabledAt !== null) parts.push(t('adminSettings.userDisabled'));
    else if (user.isAdmin) parts.push(t('adminSettings.userAdmin'));
    parts.push(t('adminSettings.userDevices', { count: user.deviceCount }));
    parts.push(t('adminSettings.userMachines', { count: user.machineCount }));
    parts.push(user.lastSeenAt === null
        ? t('adminSettings.userNeverSeen')
        : t('accountAuth.deviceLastActive', { when: formatDate(user.lastSeenAt) }));
    return parts.join(' · ');
}

/** `93784` -> `1d 2h 3m`; under a minute shows `0m`. */
export function formatAdminUptime(uptimeSec: number): string {
    const total = Math.max(0, Math.floor(uptimeSec / 60));
    const days = Math.floor(total / 1440);
    const hours = Math.floor((total % 1440) / 60);
    const minutes = total % 60;
    const parts: string[] = [];
    if (days) parts.push(`${days}d`);
    if (hours) parts.push(`${hours}h`);
    if (minutes || parts.length === 0) parts.push(`${minutes}m`);
    return parts.join(' ');
}
