import { api } from "./http";
import type { PublicHivePayload } from "@/office/publicHiveModel";

export type PublicHiveShare = { id: string; createdAt: number; token?: string };

export const hiveSharingApi = {
    get: () => api<{ publicHiveShare: Omit<PublicHiveShare, "token"> | null }>("/v1/account/hive-share"),
    create: () => api<{ publicHiveShare: PublicHiveShare }>("/v1/account/hive-share", { body: {} }),
    remove: () => api<{ success: true }>("/v1/account/hive-share", { method: "DELETE" }),
    open: (token: string) => api<{ hive: PublicHivePayload }>(`/v1/public-hive/${encodeURIComponent(token)}`, { auth: false }),
};
