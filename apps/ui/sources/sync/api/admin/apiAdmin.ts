import {
    AdminServerInfoSchema,
    AdminSessionsResponseSchema,
    AdminSettingsSchema,
    AdminUserDetailResponseSchema,
    AdminUserSchema,
    AdminUsersResponseSchema,
    type AdminServerInfo,
    type AdminSessionInfo,
    type AdminSettings,
    type AdminUser,
    type AdminUserDetailResponse,
} from '@halohive/protocol';

import { authApiOkSchema, authApiRequest, authApiRevokedCountSchema } from '@/sync/api/auth/apiPasswordAuth';

/** Admin-only API (`/v1/admin/*`). Errors are `PasswordAuthApiError` (403 for non-admins). */

export async function adminListUsers(token: string): Promise<AdminUser[]> {
    const response = await authApiRequest({ path: '/v1/admin/users', method: 'GET', token, schema: AdminUsersResponseSchema });
    return response.users;
}

export function adminGetUser(token: string, accountId: string): Promise<AdminUserDetailResponse> {
    return authApiRequest({
        path: `/v1/admin/users/${encodeURIComponent(accountId)}`,
        method: 'GET',
        token,
        schema: AdminUserDetailResponseSchema,
    });
}

export function adminCreateUser(
    token: string,
    params: Readonly<{ username: string; password: string; isAdmin?: boolean }>,
): Promise<AdminUser> {
    return authApiRequest({ path: '/v1/admin/users', method: 'POST', token, body: params, schema: AdminUserSchema });
}

export function adminUpdateUser(
    token: string,
    accountId: string,
    patch: Readonly<{ isAdmin?: boolean; disabled?: boolean; username?: string; displayName?: string | null }>,
): Promise<AdminUser> {
    return authApiRequest({
        path: `/v1/admin/users/${encodeURIComponent(accountId)}`,
        method: 'PATCH',
        token,
        body: patch,
        schema: AdminUserSchema,
    });
}

export function adminResetUserPassword(
    token: string,
    accountId: string,
    password: string,
): Promise<{ ok: true; revokedSessionCount: number }> {
    return authApiRequest({
        path: `/v1/admin/users/${encodeURIComponent(accountId)}/password`,
        method: 'POST',
        token,
        body: { password },
        schema: authApiRevokedCountSchema,
    });
}

export function adminDeleteUser(token: string, accountId: string): Promise<{ ok: true }> {
    return authApiRequest({
        path: `/v1/admin/users/${encodeURIComponent(accountId)}`,
        method: 'DELETE',
        token,
        schema: authApiOkSchema,
    });
}

export async function adminListSessions(token: string, accountId?: string): Promise<AdminSessionInfo[]> {
    const query = accountId ? `?accountId=${encodeURIComponent(accountId)}` : '';
    const response = await authApiRequest({ path: `/v1/admin/sessions${query}`, method: 'GET', token, schema: AdminSessionsResponseSchema });
    return response.sessions;
}

export function adminRevokeSession(token: string, authSessionId: string): Promise<{ ok: true }> {
    return authApiRequest({
        path: `/v1/admin/sessions/${encodeURIComponent(authSessionId)}`,
        method: 'DELETE',
        token,
        schema: authApiOkSchema,
    });
}

export function adminGetSettings(token: string): Promise<AdminSettings> {
    return authApiRequest({ path: '/v1/admin/settings', method: 'GET', token, schema: AdminSettingsSchema });
}

export function adminUpdateSettings(token: string, patch: Readonly<{ registrationOpen?: boolean }>): Promise<AdminSettings> {
    return authApiRequest({ path: '/v1/admin/settings', method: 'PATCH', token, body: patch, schema: AdminSettingsSchema });
}

export function adminGetServerInfo(token: string): Promise<AdminServerInfo> {
    return authApiRequest({ path: '/v1/admin/server', method: 'GET', token, schema: AdminServerInfoSchema });
}
