import type { AuthSessionInfo } from '@halohive/protocol';

import { resolveAuthEntryErrorMessage } from '@/components/account/auth/authEntryModel';
import { PasswordAuthApiError } from '@/sync/api/auth/apiPasswordAuth';
import { t } from '@/text';

/** Device row title: the server label ("Firefox on Linux", CLI hostname) or a kind fallback. */
export function formatAuthSessionTitle(session: Pick<AuthSessionInfo, 'label' | 'kind'>): string {
    const label = session.label?.trim();
    if (label) return label;
    return session.kind === 'cli' ? t('accountAuth.deviceKindCli') : t('accountAuth.deviceKindWeb');
}

/** Device row subtitle: this device / online now / last active date, plus where it signed in from. */
export function formatAuthSessionSubtitle(
    session: Pick<AuthSessionInfo, 'current' | 'online' | 'lastSeenAt' | 'ip' | 'kind'>,
    formatDate: (ms: number) => string = (ms) => new Date(ms).toLocaleString(),
): string {
    const status = session.current
        ? t('accountAuth.deviceThisDevice')
        : session.online
            ? t('accountAuth.deviceOnline')
            : t('accountAuth.deviceLastActive', { when: formatDate(session.lastSeenAt) });
    const kind = session.kind === 'cli' ? t('accountAuth.deviceKindCli') : t('accountAuth.deviceKindWeb');
    return session.ip ? `${status} · ${kind} · ${session.ip}` : `${status} · ${kind}`;
}

/** Current device first, then online ones, then most recently seen. */
export function sortAuthSessions<T extends Pick<AuthSessionInfo, 'current' | 'online' | 'lastSeenAt'>>(sessions: readonly T[]): T[] {
    return [...sessions].sort((a, b) => {
        if (a.current !== b.current) return a.current ? -1 : 1;
        if (a.online !== b.online) return a.online ? -1 : 1;
        return b.lastSeenAt - a.lastSeenAt;
    });
}

/** Copy for errors from the account and admin endpoints; falls back to the sign-in mapping. */
export function resolveAccountAuthErrorMessage(error: unknown): string {
    if (!(error instanceof PasswordAuthApiError)) return t('authEntry.errorGeneric');
    switch (error.code) {
        case 'invalid-password':
            return t('accountAuth.errorCurrentPasswordWrong');
        case 'last-admin':
            return t('accountAuth.errorLastAdmin');
        case 'self-action':
            return t('accountAuth.errorSelfAction');
        case 'not-found':
            return t('accountAuth.errorNotFound');
        default:
            return resolveAuthEntryErrorMessage(error.code, error.status);
    }
}
