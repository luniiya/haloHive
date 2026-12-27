import { CLI_LOGIN_COMMAND } from '@/auth/cliLoginCommand';

/** Prefix of the connection error message when the relay no longer accepts this computer's sign-in. */
export const MACHINE_SIGNED_OUT_MESSAGE_PREFIX = 'Signed out:';

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

/**
 * The relay rejects the socket handshake with `{ statusCode: 401, error: 'invalid-token' }` once the
 * session is revoked/logged out/expired (and `account-disabled` for a disabled account). The
 * `/v1/features` readiness probe is unauthenticated, so without this the daemon reconnect-loops.
 */
export function readMachineSignedOutSocketError(error: unknown): 'invalid-token' | 'account-disabled' | null {
  const data = asRecord(asRecord(error)?.data);
  const code = typeof data?.error === 'string' ? data.error : error instanceof Error ? error.message : null;
  if (code === 'invalid-token' && (data?.statusCode === undefined || data.statusCode === 401)) return 'invalid-token';
  if (code === 'account-disabled') return 'account-disabled';
  return null;
}

export function describeMachineSignedOut(reason: 'invalid-token' | 'account-disabled'): string {
  return reason === 'invalid-token'
    ? `${MACHINE_SIGNED_OUT_MESSAGE_PREFIX} the relay no longer accepts this computer's sign-in (signed out, revoked or expired). Run \`${CLI_LOGIN_COMMAND}\` to sign in again.`
    : `${MACHINE_SIGNED_OUT_MESSAGE_PREFIX} this account is disabled on the relay. Ask an admin to re-enable it, then run \`${CLI_LOGIN_COMMAND}\`.`;
}
