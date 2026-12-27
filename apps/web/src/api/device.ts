import { api } from "./http";

export type DeviceState = "pending" | "approved" | "denied" | "expired" | "consumed";
export type DeviceRequest = {
    userCode: string;
    kind: string;
    label: string | null;
    requestIp: string | null;
    createdAt: number;
    expiresAt: number;
    state: DeviceState;
};

/** "abcd efgh", "ABCD-EFGH" -> "ABCDEFGH". */
export const normalizeUserCode = (raw: string) => raw.toUpperCase().replace(/[\s-]+/g, "");

/** "ABCDEFGH" -> "ABCD-EFGH" for display. */
export const formatUserCode = (code: string) => {
    const c = normalizeUserCode(code);
    return c.length > 4 ? `${c.slice(0, 4)}-${c.slice(4)}` : c;
};

export const deviceApi = {
    get: (code: string) => api<DeviceRequest>(`/v1/auth/device/${encodeURIComponent(normalizeUserCode(code))}`),
    approve: (code: string) => api<unknown>("/v1/auth/device/approve", { body: { userCode: normalizeUserCode(code) } }),
    deny: (code: string) => api<unknown>("/v1/auth/device/deny", { body: { userCode: normalizeUserCode(code) } }),
};
