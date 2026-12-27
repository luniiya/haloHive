import type { DeviceInfo } from "./admin";
import type { Account } from "./auth";
import { api } from "./http";

/** The signed-in user's own profile, password and signed-in devices. */
export const accountApi = {
    update: (body: { username?: string; displayName?: string | null; email?: string | null }) => api<Account>("/v1/account", { method: "PATCH", body }),
    changePassword: (body: { currentPassword: string; newPassword: string; signOutOthers: boolean }) =>
        api<{ ok: true; revokedSessionCount: number }>("/v1/account/password", { body }),
    devices: () => api<{ sessions: DeviceInfo[] }>("/v1/account/sessions"),
    revokeDevice: (id: string) => api<{ ok: true }>(`/v1/account/sessions/${encodeURIComponent(id)}`, { method: "DELETE" }),
    revokeOtherDevices: () => api<{ ok: true; revokedSessionCount: number }>("/v1/account/sessions", { method: "DELETE" }),
};
