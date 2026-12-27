import {
    AccountSessionsResponseSchema,
    AuthAccountSchema,
    AuthMeResponseSchema,
    AuthTokenResponseSchema,
    DeviceAuthRequestInfoSchema,
    SetupStatusResponseSchema,
    type AuthAccount,
    type AuthMeResponse,
    type AuthSessionInfo,
    type AuthTokenResponse,
    type DeviceAuthRequestInfo,
    type SetupStatusResponse,
} from '@halohive/protocol';

import { serverFetch } from '@/sync/http/client';

/**
 * Error from the password / device auth API. `code` is the server's `error` string
 * (`invalid-credentials`, `registration-closed`, ...), `network` when the server could not be
 * reached, or `invalid-response` when the body did not match the protocol schema.
 */
export class PasswordAuthApiError extends Error {
    readonly code: string;
    readonly status: number | null;

    constructor(code: string, status: number | null) {
        super(`password-auth: ${code}${status === null ? '' : ` (${status})`}`);
        this.name = 'PasswordAuthApiError';
        this.code = code;
        this.status = status;
    }
}

export type SchemaLike<T> = { safeParse: (value: unknown) => { success: true; data: T } | { success: false } };

async function readErrorCode(response: Response): Promise<string> {
    try {
        const body = await response.json();
        if (body && typeof body === 'object' && typeof (body as { error?: unknown }).error === 'string') {
            return (body as { error: string }).error;
        }
    } catch {
        // not JSON
    }
    return `http-${response.status}`;
}

export async function authApiRequest<T>(params: Readonly<{
    path: string;
    method: 'GET' | 'POST' | 'PATCH' | 'DELETE';
    token?: string | null;
    body?: unknown;
    schema: SchemaLike<T>;
    timeoutMs?: number;
}>): Promise<T> {
    const headers: Record<string, string> = {};
    if (params.body !== undefined) headers['Content-Type'] = 'application/json';
    if (params.token) headers.Authorization = `Bearer ${params.token}`;

    let response: Response;
    try {
        response = await serverFetch(
            params.path,
            {
                method: params.method,
                headers,
                ...(params.body !== undefined ? { body: JSON.stringify(params.body) } : {}),
            },
            {
                includeAuth: false,
                retry: 'none',
                // Auth calls are user-initiated; never let a read-lifetime supervisor hold them.
                recoveryRead: false,
                ...(params.timeoutMs ? { timeoutMs: params.timeoutMs } : {}),
            },
        );
    } catch {
        throw new PasswordAuthApiError('network', null);
    }

    if (!response.ok) {
        throw new PasswordAuthApiError(await readErrorCode(response), response.status);
    }

    let json: unknown;
    try {
        json = await response.json();
    } catch {
        throw new PasswordAuthApiError('invalid-response', response.status);
    }
    const parsed = params.schema.safeParse(json);
    if (!parsed.success) throw new PasswordAuthApiError('invalid-response', response.status);
    return parsed.data;
}

export const authApiOkSchema: SchemaLike<{ ok: true }> = {
    safeParse: (value) =>
        value && typeof value === 'object' && (value as { ok?: unknown }).ok === true
            ? { success: true, data: { ok: true } }
            : { success: false },
};

export const authApiRevokedCountSchema: SchemaLike<{ ok: true; revokedSessionCount: number }> = {
    safeParse: (value) => {
        const v = value as { ok?: unknown; revokedSessionCount?: unknown } | null;
        return v && v.ok === true && typeof v.revokedSessionCount === 'number'
            ? { success: true, data: { ok: true, revokedSessionCount: v.revokedSessionCount } }
            : { success: false };
    },
};

const WEB_CLIENT = { kind: 'web' as const };

export function fetchSetupStatus(options?: Readonly<{ timeoutMs?: number }>): Promise<SetupStatusResponse> {
    return authApiRequest({
        path: '/v1/auth/setup-status',
        method: 'GET',
        schema: SetupStatusResponseSchema,
        timeoutMs: options?.timeoutMs,
    });
}

export function setupAdminAccount(params: Readonly<{ username: string; password: string }>): Promise<AuthTokenResponse> {
    return authApiRequest({
        path: '/v1/auth/setup',
        method: 'POST',
        body: { ...params, client: WEB_CLIENT },
        schema: AuthTokenResponseSchema,
    });
}

export function registerPasswordAccount(params: Readonly<{ username: string; password: string }>): Promise<AuthTokenResponse> {
    return authApiRequest({
        path: '/v1/auth/register',
        method: 'POST',
        body: { ...params, client: WEB_CLIENT },
        schema: AuthTokenResponseSchema,
    });
}

export function loginWithPassword(params: Readonly<{ username: string; password: string }>): Promise<AuthTokenResponse> {
    return authApiRequest({
        path: '/v1/auth/login',
        method: 'POST',
        body: { ...params, client: WEB_CLIENT },
        schema: AuthTokenResponseSchema,
    });
}

export function logoutAuthSession(token: string): Promise<{ ok: true }> {
    return authApiRequest({ path: '/v1/auth/logout', method: 'POST', token, schema: authApiOkSchema });
}

export function fetchAuthMe(token: string): Promise<AuthMeResponse> {
    return authApiRequest({ path: '/v1/auth/me', method: 'GET', token, schema: AuthMeResponseSchema });
}

export function fetchDeviceAuthRequest(token: string, userCode: string): Promise<DeviceAuthRequestInfo> {
    return authApiRequest({
        path: `/v1/auth/device/${encodeURIComponent(userCode)}`,
        method: 'GET',
        token,
        schema: DeviceAuthRequestInfoSchema,
    });
}

/** The server answers an approve/deny with the request's updated info (state approved/denied). */
export function decideDeviceAuthRequest(token: string, userCode: string, decision: 'approve' | 'deny'): Promise<DeviceAuthRequestInfo> {
    return authApiRequest({
        path: `/v1/auth/device/${decision}`,
        method: 'POST',
        token,
        body: { userCode },
        schema: DeviceAuthRequestInfoSchema,
    });
}

export function updateOwnAccount(
    token: string,
    patch: Readonly<{ username?: string; displayName?: string | null }>,
): Promise<AuthAccount> {
    return authApiRequest({ path: '/v1/account', method: 'PATCH', token, body: patch, schema: AuthAccountSchema });
}

export function changeOwnPassword(
    token: string,
    params: Readonly<{ currentPassword: string; newPassword: string; signOutOthers?: boolean }>,
): Promise<{ ok: true; revokedSessionCount: number }> {
    return authApiRequest({ path: '/v1/account/password', method: 'POST', token, body: params, schema: authApiRevokedCountSchema });
}

export async function listOwnAuthSessions(token: string): Promise<AuthSessionInfo[]> {
    const response = await authApiRequest({ path: '/v1/account/sessions', method: 'GET', token, schema: AccountSessionsResponseSchema });
    return response.sessions;
}

export function revokeOwnAuthSession(token: string, authSessionId: string): Promise<{ ok: true }> {
    return authApiRequest({
        path: `/v1/account/sessions/${encodeURIComponent(authSessionId)}`,
        method: 'DELETE',
        token,
        schema: authApiOkSchema,
    });
}

export function revokeOtherAuthSessions(token: string): Promise<{ ok: true; revokedSessionCount: number }> {
    return authApiRequest({ path: '/v1/account/sessions', method: 'DELETE', token, schema: authApiRevokedCountSchema });
}
