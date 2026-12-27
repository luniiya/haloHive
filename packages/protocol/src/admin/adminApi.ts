import { z } from 'zod';
import { lazySchema } from '../lazySchema.js';
import { AuthAccountSchema, AuthSessionKindSchema } from '../auth/passwordAuth.js';

/** One signed-in device (AuthSession) as shown in device lists. Times are epoch ms. */
export const AuthSessionInfoSchema = lazySchema(() =>
  z.object({
    id: z.string(),
    kind: AuthSessionKindSchema,
    label: z.string().nullable(),
    userAgent: z.string().nullable(),
    ip: z.string().nullable(),
    createdAt: z.number(),
    lastSeenAt: z.number(),
    current: z.boolean(),
    online: z.boolean(),
  }),
);
export type AuthSessionInfo = z.infer<typeof AuthSessionInfoSchema>;

export const AccountSessionsResponseSchema = lazySchema(() => z.object({ sessions: z.array(AuthSessionInfoSchema) }));
export type AccountSessionsResponse = z.infer<typeof AccountSessionsResponseSchema>;

export const UpdateAccountRequestSchema = lazySchema(() =>
  z.object({
    username: z.string().min(1).max(256).optional(),
    displayName: z.string().max(256).nullable().optional(),
    /** null or "" removes the email. */
    email: z.string().max(320).nullable().optional(),
  }),
);
export type UpdateAccountRequest = z.infer<typeof UpdateAccountRequestSchema>;

export const ChangePasswordRequestSchema = lazySchema(() =>
  z.object({
    currentPassword: z.string().min(1).max(1024),
    newPassword: z.string().min(1).max(1024),
    signOutOthers: z.boolean().optional(),
  }),
);
export type ChangePasswordRequest = z.infer<typeof ChangePasswordRequestSchema>;

export const AdminUserSchema = lazySchema(() =>
  AuthAccountSchema.extend({
    disabledAt: z.number().nullable(),
    createdAt: z.number(),
    lastSeenAt: z.number().nullable(),
    deviceCount: z.number(),
    machineCount: z.number(),
    sessionCount: z.number(),
  }),
);
export type AdminUser = z.infer<typeof AdminUserSchema>;

export const AdminUsersResponseSchema = lazySchema(() => z.object({ users: z.array(AdminUserSchema) }));
export type AdminUsersResponse = z.infer<typeof AdminUsersResponseSchema>;

export const AdminUserDetailResponseSchema = lazySchema(() =>
  z.object({ user: AdminUserSchema, devices: z.array(AuthSessionInfoSchema) }),
);
export type AdminUserDetailResponse = z.infer<typeof AdminUserDetailResponseSchema>;

export const AdminCreateUserRequestSchema = lazySchema(() =>
  z.object({
    username: z.string().min(1).max(256),
    password: z.string().min(1).max(1024),
    isAdmin: z.boolean().optional(),
  }),
);
export type AdminCreateUserRequest = z.infer<typeof AdminCreateUserRequestSchema>;

export const AdminUpdateUserRequestSchema = lazySchema(() =>
  z.object({
    isAdmin: z.boolean().optional(),
    disabled: z.boolean().optional(),
    username: z.string().min(1).max(256).optional(),
    displayName: z.string().max(256).nullable().optional(),
  }),
);
export type AdminUpdateUserRequest = z.infer<typeof AdminUpdateUserRequestSchema>;

export const AdminResetPasswordRequestSchema = lazySchema(() => z.object({ password: z.string().min(1).max(1024) }));
export type AdminResetPasswordRequest = z.infer<typeof AdminResetPasswordRequestSchema>;

export const AdminSessionInfoSchema = lazySchema(() =>
  AuthSessionInfoSchema.extend({ accountId: z.string(), username: z.string() }),
);
export type AdminSessionInfo = z.infer<typeof AdminSessionInfoSchema>;

export const AdminSessionsResponseSchema = lazySchema(() => z.object({ sessions: z.array(AdminSessionInfoSchema) }));
export type AdminSessionsResponse = z.infer<typeof AdminSessionsResponseSchema>;

export const AdminSettingsSchema = lazySchema(() => z.object({ registrationOpen: z.boolean() }));
export type AdminSettings = z.infer<typeof AdminSettingsSchema>;

export const AdminUpdateSettingsRequestSchema = lazySchema(() => z.object({ registrationOpen: z.boolean().optional() }));
export type AdminUpdateSettingsRequest = z.infer<typeof AdminUpdateSettingsRequestSchema>;

export const AdminServerInfoSchema = lazySchema(() =>
  z.object({
    version: z.string(),
    startedAt: z.number(),
    uptimeSec: z.number(),
    dbEngine: z.string(),
    counts: z.object({
      users: z.number(),
      admins: z.number(),
      machines: z.number(),
      agentSessions: z.number(),
      onlineDevices: z.number(),
    }),
  }),
);
export type AdminServerInfo = z.infer<typeof AdminServerInfoSchema>;
