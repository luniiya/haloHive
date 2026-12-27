import type { Account } from "./auth";
import { api } from "./http";

export type DeviceInfo = { id: string; kind: "web" | "cli"; label: string | null; userAgent: string | null; ip: string | null; createdAt: number; lastSeenAt: number; current: boolean; online: boolean };
export type AdminUser = Account & { disabledAt: number | null; createdAt: number; lastSeenAt: number | null; deviceCount: number; machineCount: number; sessionCount: number };
export type AdminDevice = DeviceInfo & { accountId: string; username: string };
export type ServerInfo = { version: string; startedAt: number; uptimeSec: number; dbEngine: string; counts: { users: number; admins: number; machines: number; agentSessions: number; onlineDevices: number } };

const enc = encodeURIComponent;

export const adminApi = {
    server: () => api<ServerInfo>("/v1/admin/server"),
    settings: () => api<{ registrationOpen: boolean }>("/v1/admin/settings"),
    updateSettings: (body: { registrationOpen?: boolean }) => api<{ registrationOpen: boolean }>("/v1/admin/settings", { method: "PATCH", body }),
    users: () => api<{ users: AdminUser[] }>("/v1/admin/users"),
    user: (id: string) => api<{ user: AdminUser; devices: DeviceInfo[] }>(`/v1/admin/users/${enc(id)}`),
    createUser: (body: { username: string; password: string; isAdmin?: boolean }) => api<AdminUser>("/v1/admin/users", { body }),
    updateUser: (id: string, body: { isAdmin?: boolean; disabled?: boolean; username?: string; displayName?: string | null }) =>
        api<AdminUser>(`/v1/admin/users/${enc(id)}`, { method: "PATCH", body }),
    resetPassword: (id: string, password: string) => api<{ ok: true; revokedSessionCount: number }>(`/v1/admin/users/${enc(id)}/password`, { body: { password } }),
    deleteUser: (id: string) => api<{ ok: true }>(`/v1/admin/users/${enc(id)}`, { method: "DELETE" }),
    devices: (accountId?: string) => api<{ sessions: AdminDevice[] }>(`/v1/admin/sessions${accountId ? `?accountId=${enc(accountId)}` : ""}`),
    revokeDevice: (id: string) => api<{ ok: true }>(`/v1/admin/sessions/${enc(id)}`, { method: "DELETE" }),
};
