import {
    normalizeUsername,
    PASSWORD_MAX_LENGTH,
    PASSWORD_MIN_LENGTH,
    USERNAME_MAX_LENGTH,
    USERNAME_MIN_LENGTH,
    type SetupStatusResponse,
} from '@halohive/protocol';

import { t } from '@/text';

/** What the auth entry panel shows: first-run admin creation, sign in, or self sign-up. */
export type AuthEntryMode = 'setup' | 'login' | 'register';

export type AuthEntryFormValues = Readonly<{
    username: string;
    password: string;
    confirmPassword: string;
}>;

/** The mode the server status forces, or the user's choice when the server allows it. */
export function resolveAuthEntryMode(
    status: SetupStatusResponse,
    requested: AuthEntryMode | null,
): AuthEntryMode {
    if (status.needsSetup) return 'setup';
    if (requested === 'register' && status.registration === 'open') return 'register';
    return 'login';
}

export function authEntryNeedsConfirmPassword(mode: AuthEntryMode): boolean {
    return mode !== 'login';
}

/**
 * Client-side check before hitting the server. Sign in only checks for empty fields so
 * the server keeps the single generic `invalid-credentials` answer; setup and sign-up
 * check the username and password rules too.
 */
export function validateAuthEntryForm(mode: AuthEntryMode, values: AuthEntryFormValues): string | null {
    if (!values.username.trim() || !values.password) {
        return t('authEntry.errorMissingFields');
    }
    if (mode === 'login') return null;
    if (normalizeUsername(values.username) === null) {
        return t('authEntry.errorInvalidUsername', { min: USERNAME_MIN_LENGTH, max: USERNAME_MAX_LENGTH });
    }
    if (values.password.length < PASSWORD_MIN_LENGTH || values.password.length > PASSWORD_MAX_LENGTH) {
        return t('authEntry.errorWeakPassword', { min: PASSWORD_MIN_LENGTH });
    }
    if (values.password !== values.confirmPassword) {
        return t('authEntry.errorPasswordMismatch');
    }
    return null;
}

/** Maps a `PasswordAuthApiError.code` (server `error` string, `network`, `http-429`...) to copy. */
export function resolveAuthEntryErrorMessage(code: string, status: number | null): string {
    switch (code) {
        case 'invalid-credentials':
            return t('authEntry.errorInvalidCredentials');
        case 'invalid-username':
            return t('authEntry.errorInvalidUsername', { min: USERNAME_MIN_LENGTH, max: USERNAME_MAX_LENGTH });
        case 'weak-password':
            return t('authEntry.errorWeakPassword', { min: PASSWORD_MIN_LENGTH });
        case 'username-taken':
            return t('authEntry.errorUsernameTaken');
        case 'setup-complete':
            return t('authEntry.errorSetupComplete');
        case 'setup-required':
            return t('authEntry.errorSetupRequired');
        case 'registration-closed':
            return t('authEntry.errorRegistrationClosed');
        case 'account-disabled':
            return t('authEntry.errorAccountDisabled');
        case 'network':
            return t('authEntry.errorNetwork');
        default:
            if (status === 429) return t('authEntry.errorRateLimited');
            return t('authEntry.errorGeneric');
    }
}

/** Server errors that mean the cached setup status is stale and must be refetched. */
export function authEntryErrorInvalidatesStatus(code: string): boolean {
    return code === 'setup-complete' || code === 'setup-required' || code === 'registration-closed';
}
