import { BUG_KEY_PREFIX, type BugItem } from "@/sessions/bugsModel";
import { api } from "./http";

export const bugsApi = {
    list: () => api<{ items: BugItem[] }>(`/v1/kv?prefix=${encodeURIComponent(BUG_KEY_PREFIX)}&limit=1000`),
    save: (mutation: BugItem) => api<{ success: true }>("/v1/kv", { body: { mutations: [mutation] } }),
};
