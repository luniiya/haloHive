import { z } from 'zod';
import { lazySchema } from '../lazySchema.js';
import { AuthTokenResponseSchema } from './passwordAuth.js';

/** Unambiguous consonants only (no vowels: no accidental words; no 0/O/1/I confusion). */
export const DEVICE_USER_CODE_ALPHABET = 'BCDFGHJKLMNPQRSTVWXZ';
export const DEVICE_USER_CODE_LENGTH = 8;

/** Uppercases, drops separators/spaces; returns `BCDFGHJK` (no dash) or null. */
export function normalizeDeviceUserCode(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const value = raw.toUpperCase().replace(/[\s-]+/g, '');
  if (value.length !== DEVICE_USER_CODE_LENGTH) return null;
  for (const ch of value) {
    if (!DEVICE_USER_CODE_ALPHABET.includes(ch)) return null;
  }
  return value;
}

/** `BCDFGHJK` -> `BCDF-GHJK`. */
export function formatDeviceUserCode(normalized: string): string {
  return `${normalized.slice(0, 4)}-${normalized.slice(4)}`;
}

export const DEVICE_AUTH_ERROR_CODES = [
  'authorization_pending',
  'slow_down',
  'access_denied',
  'expired_token',
  'invalid_grant',
] as const;
export const DeviceAuthErrorCodeSchema = lazySchema(() => z.enum(DEVICE_AUTH_ERROR_CODES));
export type DeviceAuthErrorCode = z.infer<typeof DeviceAuthErrorCodeSchema>;

export const DeviceAuthStateSchema = lazySchema(() => z.enum(['pending', 'approved', 'denied', 'expired', 'consumed']));
export type DeviceAuthState = z.infer<typeof DeviceAuthStateSchema>;

export const DeviceAuthStartRequestSchema = lazySchema(() =>
  z.object({
    kind: z.literal('cli').optional(),
    label: z.string().max(120).optional(),
  }),
);
export type DeviceAuthStartRequest = z.infer<typeof DeviceAuthStartRequestSchema>;

export const DeviceAuthStartResponseSchema = lazySchema(() =>
  z.object({
    deviceCode: z.string(),
    userCode: z.string(),
    verificationUrl: z.string(),
    verificationUrlComplete: z.string(),
    expiresAt: z.number(),
    interval: z.number(),
  }),
);
export type DeviceAuthStartResponse = z.infer<typeof DeviceAuthStartResponseSchema>;

export const DeviceAuthTokenRequestSchema = lazySchema(() => z.object({ deviceCode: z.string().min(1).max(256) }));
export type DeviceAuthTokenRequest = z.infer<typeof DeviceAuthTokenRequestSchema>;

export const DeviceAuthTokenResponseSchema = AuthTokenResponseSchema;

export const DeviceAuthErrorResponseSchema = lazySchema(() => z.object({ error: DeviceAuthErrorCodeSchema }));
export type DeviceAuthErrorResponse = z.infer<typeof DeviceAuthErrorResponseSchema>;

export const DeviceAuthRequestInfoSchema = lazySchema(() =>
  z.object({
    userCode: z.string(),
    kind: z.string(),
    label: z.string().nullable(),
    requestIp: z.string().nullable(),
    createdAt: z.number(),
    expiresAt: z.number(),
    state: DeviceAuthStateSchema,
  }),
);
export type DeviceAuthRequestInfo = z.infer<typeof DeviceAuthRequestInfoSchema>;

export const DeviceAuthDecisionRequestSchema = lazySchema(() => z.object({ userCode: z.string().min(1).max(32) }));
export type DeviceAuthDecisionRequest = z.infer<typeof DeviceAuthDecisionRequestSchema>;
