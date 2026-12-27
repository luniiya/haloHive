import { z } from 'zod';
import { lazySchema } from '../lazySchema.js';

export const USERNAME_MIN_LENGTH = 3;
export const USERNAME_MAX_LENGTH = 32;
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 1024;
export const DISPLAY_NAME_MAX_LENGTH = 64;
export const EMAIL_MAX_LENGTH = 320;

const USERNAME_PATTERN = /^[a-z0-9._-]+$/;

/** Lowercases and trims; returns null when the result is not a valid username. */
export function normalizeUsername(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const value = raw.trim().toLowerCase();
  if (value.length < USERNAME_MIN_LENGTH || value.length > USERNAME_MAX_LENGTH) return null;
  if (!USERNAME_PATTERN.test(value)) return null;
  return value;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/;

/** Lowercases and trims; returns null when the result does not look like an email address. */
export function normalizeEmail(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const value = raw.trim().toLowerCase();
  if (!value || value.length > EMAIL_MAX_LENGTH || !EMAIL_PATTERN.test(value)) return null;
  return value;
}

export const PASSWORD_AUTH_ERROR_CODES = [
  'invalid-credentials',
  'invalid-username',
  'weak-password',
  'username-taken',
  'setup-complete',
  'setup-required',
  'registration-closed',
  'account-disabled',
  'invalid-password',
  'last-admin',
  'self-action',
  'not-found',
  'invalid-email',
  'email-taken',
] as const;
export const PasswordAuthErrorCodeSchema = lazySchema(() => z.enum(PASSWORD_AUTH_ERROR_CODES));
export type PasswordAuthErrorCode = z.infer<typeof PasswordAuthErrorCodeSchema>;

export const RegistrationModeSchema = lazySchema(() => z.enum(['closed', 'open']));
export type RegistrationMode = z.infer<typeof RegistrationModeSchema>;

export const AuthSessionKindSchema = lazySchema(() => z.enum(['web', 'cli']));
export type AuthSessionKind = z.infer<typeof AuthSessionKindSchema>;

/** Accepts any string; the server normalizes and answers `invalid-username` itself. */
export const UsernameInputSchema = lazySchema(() => z.string().min(1).max(256));
export const PasswordInputSchema = lazySchema(() => z.string().min(1).max(PASSWORD_MAX_LENGTH));

export const AuthClientInfoSchema = lazySchema(() =>
  z.object({
    kind: AuthSessionKindSchema.optional(),
    label: z.string().max(120).optional(),
  }),
);
export type AuthClientInfo = z.infer<typeof AuthClientInfoSchema>;

export const SetupStatusResponseSchema = lazySchema(() =>
  z.object({
    needsSetup: z.boolean(),
    registration: RegistrationModeSchema,
  }),
);
export type SetupStatusResponse = z.infer<typeof SetupStatusResponseSchema>;

export const PasswordCredentialsRequestSchema = lazySchema(() =>
  z.object({
    username: UsernameInputSchema,
    password: PasswordInputSchema,
    client: AuthClientInfoSchema.optional(),
  }),
);
export type PasswordCredentialsRequest = z.infer<typeof PasswordCredentialsRequestSchema>;

export const AuthAccountSchema = lazySchema(() =>
  z.object({
    id: z.string(),
    username: z.string(),
    displayName: z.string().nullable(),
    /** Contact email; null when none is set. Older servers leave it out. */
    email: z.string().nullable().optional(),
    isAdmin: z.boolean(),
  }),
);
export type AuthAccount = z.infer<typeof AuthAccountSchema>;

export const AuthTokenResponseSchema = lazySchema(() =>
  z.object({
    token: z.string(),
    account: AuthAccountSchema,
  }),
);
export type AuthTokenResponse = z.infer<typeof AuthTokenResponseSchema>;

export const AuthMeResponseSchema = lazySchema(() =>
  AuthAccountSchema.extend({
    authSessionId: z.string(),
  }),
);
export type AuthMeResponse = z.infer<typeof AuthMeResponseSchema>;

export const PasswordAuthErrorResponseSchema = lazySchema(() =>
  z.object({
    error: PasswordAuthErrorCodeSchema,
  }),
);
export type PasswordAuthErrorResponse = z.infer<typeof PasswordAuthErrorResponseSchema>;
