/**
 * HTTP client for the username/password and device-approval sign-in routes
 * (`/v1/auth/login`, `/v1/auth/device*`, `/v1/auth/logout`).
 *
 * Every call takes an explicit `serverUrl` so commands and tests decide which relay they talk to.
 */
import {
  AuthTokenResponseSchema,
  DeviceAuthRequestInfoSchema,
  DeviceAuthStartResponseSchema,
  type AuthTokenResponse,
  type DeviceAuthRequestInfo,
  type DeviceAuthStartResponse,
} from '@halohive/protocol';

export type PasswordAuthFetch = typeof fetch;

/** `code` is the server `error` string, `network` when unreachable, `invalid-response` on a bad body. */
export class CliAuthApiError extends Error {
  readonly code: string;
  readonly status: number | null;

  constructor(code: string, status: number | null, message?: string) {
    super(message ?? `${code}${status === null ? '' : ` (HTTP ${status})`}`);
    this.name = 'CliAuthApiError';
    this.code = code;
    this.status = status;
  }
}

type SchemaLike<T> = { safeParse: (value: unknown) => { success: true; data: T } | { success: false } };

const OK_SCHEMA: SchemaLike<{ ok: true }> = {
  safeParse: (value) =>
    value && typeof value === 'object' && (value as { ok?: unknown }).ok === true
      ? { success: true, data: { ok: true } }
      : { success: false },
};

const DEFAULT_TIMEOUT_MS = 15_000;

function joinUrl(serverUrl: string, path: string): string {
  return `${serverUrl.trim().replace(/\/+$/u, '')}${path}`;
}

async function readJson(response: Response): Promise<unknown> {
  const text = await response.text().catch(() => '');
  if (!text) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

async function request<T>(params: Readonly<{
  serverUrl: string;
  path: string;
  method: 'GET' | 'POST';
  token?: string | null;
  body?: unknown;
  schema: SchemaLike<T>;
  timeoutMs?: number;
  fetchImpl?: PasswordAuthFetch;
}>): Promise<T> {
  const headers: Record<string, string> = {};
  if (params.body !== undefined) headers['Content-Type'] = 'application/json';
  if (params.token) headers.Authorization = `Bearer ${params.token}`;
  const fetchImpl = params.fetchImpl ?? fetch;

  let response: Response;
  try {
    response = await fetchImpl(joinUrl(params.serverUrl, params.path), {
      method: params.method,
      headers,
      ...(params.body !== undefined ? { body: JSON.stringify(params.body) } : {}),
      signal: AbortSignal.timeout(params.timeoutMs ?? DEFAULT_TIMEOUT_MS),
    });
  } catch (error) {
    throw new CliAuthApiError('network', null, error instanceof Error ? error.message : String(error));
  }

  const json = await readJson(response);
  if (!response.ok) {
    const code = json && typeof json === 'object' && typeof (json as { error?: unknown }).error === 'string'
      ? (json as { error: string }).error
      : `http-${response.status}`;
    throw new CliAuthApiError(code, response.status);
  }
  const parsed = params.schema.safeParse(json);
  if (!parsed.success) throw new CliAuthApiError('invalid-response', response.status);
  return parsed.data;
}

export type CliClientInfo = Readonly<{ kind: 'cli'; label?: string }>;

export function loginWithPasswordRequest(params: Readonly<{
  serverUrl: string;
  username: string;
  password: string;
  client: CliClientInfo;
  fetchImpl?: PasswordAuthFetch;
}>): Promise<AuthTokenResponse> {
  return request({
    serverUrl: params.serverUrl,
    path: '/v1/auth/login',
    method: 'POST',
    body: { username: params.username, password: params.password, client: params.client },
    schema: AuthTokenResponseSchema,
    fetchImpl: params.fetchImpl,
  });
}

export function startDeviceAuthRequest(params: Readonly<{
  serverUrl: string;
  label?: string;
  fetchImpl?: PasswordAuthFetch;
}>): Promise<DeviceAuthStartResponse> {
  return request({
    serverUrl: params.serverUrl,
    path: '/v1/auth/device',
    method: 'POST',
    body: { kind: 'cli', ...(params.label ? { label: params.label.slice(0, 120) } : {}) },
    schema: DeviceAuthStartResponseSchema,
    fetchImpl: params.fetchImpl,
  });
}

export type DeviceTokenPollResult =
  | Readonly<{ state: 'approved'; response: AuthTokenResponse }>
  | Readonly<{ state: 'pending' }>
  | Readonly<{ state: 'slow_down' }>
  | Readonly<{ state: 'denied' }>
  | Readonly<{ state: 'expired' }>
  | Readonly<{ state: 'invalid' }>;

/** One RFC 8628 style poll; protocol outcomes become states, transport failures throw. */
export async function pollDeviceAuthToken(params: Readonly<{
  serverUrl: string;
  deviceCode: string;
  timeoutMs?: number;
  fetchImpl?: PasswordAuthFetch;
}>): Promise<DeviceTokenPollResult> {
  try {
    const response = await request({
      serverUrl: params.serverUrl,
      path: '/v1/auth/device/token',
      method: 'POST',
      body: { deviceCode: params.deviceCode },
      schema: AuthTokenResponseSchema,
      timeoutMs: params.timeoutMs,
      fetchImpl: params.fetchImpl,
    });
    return { state: 'approved', response };
  } catch (error) {
    if (!(error instanceof CliAuthApiError)) throw error;
    switch (error.code) {
      case 'authorization_pending':
        return { state: 'pending' };
      case 'slow_down':
        return { state: 'slow_down' };
      case 'access_denied':
        return { state: 'denied' };
      case 'expired_token':
        return { state: 'expired' };
      case 'invalid_grant':
        return { state: 'invalid' };
      default:
        throw error;
    }
  }
}

export function approveDeviceAuthRequest(params: Readonly<{
  serverUrl: string;
  token: string;
  userCode: string;
  decision: 'approve' | 'deny';
  fetchImpl?: PasswordAuthFetch;
}>): Promise<DeviceAuthRequestInfo> {
  return request({
    serverUrl: params.serverUrl,
    path: params.decision === 'approve' ? '/v1/auth/device/approve' : '/v1/auth/device/deny',
    method: 'POST',
    token: params.token,
    body: { userCode: params.userCode },
    schema: DeviceAuthRequestInfoSchema,
    fetchImpl: params.fetchImpl,
  });
}

/** Revokes the server-side AuthSession behind `token`. */
export function logoutAuthSessionRequest(params: Readonly<{
  serverUrl: string;
  token: string;
  timeoutMs?: number;
  fetchImpl?: PasswordAuthFetch;
}>): Promise<{ ok: true }> {
  return request({
    serverUrl: params.serverUrl,
    path: '/v1/auth/logout',
    method: 'POST',
    token: params.token,
    body: {},
    schema: OK_SCHEMA,
    timeoutMs: params.timeoutMs,
    fetchImpl: params.fetchImpl,
  });
}
