import { readNonBlankOpaqueIdentifier } from '@/utils/opaqueIdentifiers';

export const HALOHIVE_SESSION_ID_ENV_KEY = 'HALOHIVE_SESSION_ID' as const;

/** Returns a usable non-blank managed session id, excluding local `offline-*` placeholders. */
export function normalizeCurrentHaloHiveSessionId(value: unknown): string | null {
  const sessionId = readNonBlankOpaqueIdentifier(value);
  return sessionId && !sessionId.startsWith('offline-') ? sessionId : null;
}

/** Reads the ambient managed session id from an environment after canonical normalization. */
export function readCurrentHaloHiveSessionIdFromEnv(
  env: NodeJS.ProcessEnv = process.env,
): string | null {
  return normalizeCurrentHaloHiveSessionId(env[HALOHIVE_SESSION_ID_ENV_KEY]);
}

/** Returns a copied environment with the managed session id set, or removed when unusable. */
export function withCurrentHaloHiveSessionId(
  env: Record<string, string>,
  sessionId: unknown,
): Record<string, string>;
export function withCurrentHaloHiveSessionId(
  env: NodeJS.ProcessEnv,
  sessionId: unknown,
): NodeJS.ProcessEnv;
export function withCurrentHaloHiveSessionId(
  env: NodeJS.ProcessEnv,
  sessionId: unknown,
): NodeJS.ProcessEnv {
  const resolvedSessionId = normalizeCurrentHaloHiveSessionId(sessionId);
  const nextEnv: NodeJS.ProcessEnv = { ...env };
  if (resolvedSessionId) {
    nextEnv[HALOHIVE_SESSION_ID_ENV_KEY] = resolvedSessionId;
  } else {
    delete nextEnv[HALOHIVE_SESSION_ID_ENV_KEY];
  }
  return nextEnv;
}
