import type { PublicShare } from "@/sessions/sharingModel";
import { api } from "./http";

const enc = encodeURIComponent;

export type SharedSession = {
    session: { id: string; encryptionMode: "e2ee" | "plain"; metadata: string | null; active: boolean; createdAt: number; updatedAt: number };
    owner: { firstName: string | null; lastName: string | null; username: string | null } | null;
    messagesAccessToken?: string;
};

export const sharingApi = {
    get: (sid: string) => api<{ publicShare: PublicShare | null }>(`/v1/sessions/${enc(sid)}/public-share`),
    create: (sid: string, body: Record<string, unknown>) => api<{ publicShare: PublicShare }>(`/v1/sessions/${enc(sid)}/public-share`, { body }),
    remove: (sid: string) => api<{ success: true }>(`/v1/sessions/${enc(sid)}/public-share`, { method: "DELETE" }),
    /** Opening a link counts as a use. */
    open: (token: string, consent: boolean) => api<SharedSession>(`/v1/public-share/${enc(token)}${consent ? "?consent=true" : ""}`, { auth: false }),
    messages: (token: string, consent: boolean, accessToken: string | undefined) =>
        api<{ messages: import("./sessions").StoredMessage[]; hasMore: boolean }>(`/v1/public-share/${enc(token)}/messages${consent ? "?consent=true" : ""}`, {
            auth: false,
            headers: accessToken ? { "x-public-share-messages-access-token": accessToken } : undefined,
        }),
};
