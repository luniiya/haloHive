import { api } from "./http";

export type AccountSettings = Record<string, unknown>;
type Envelope = { t: "plain"; v: AccountSettings } | { t: "encrypted"; c: string };
type GetResponse = { content: Envelope | null; version: number };
type UpdateResponse =
    | { success: true; version: number }
    | { success: false; error: "version-mismatch"; currentVersion: number; currentContent: Envelope | null };

const plain = (content: Envelope | null): AccountSettings => (content?.t === "plain" ? content.v : {});

export const settingsApi = {
    get: async () => {
        const res = await api<GetResponse>("/v2/account/settings");
        return { settings: plain(res.content), version: res.version };
    },
    /** Read-modify-write that retries on a version race, so keys other clients set are kept. */
    update: async (change: (current: AccountSettings) => AccountSettings) => {
        let { settings, version } = await settingsApi.get();
        for (let attempt = 0; attempt < 3; attempt++) {
            const next = change(settings);
            const res = await api<UpdateResponse>("/v2/account/settings", {
                body: { content: { t: "plain", v: next }, expectedVersion: version },
            });
            if (res.success) return { settings: next, version: res.version };
            settings = plain(res.currentContent);
            version = res.currentVersion;
        }
        throw new Error("settings-version-mismatch");
    },
};
