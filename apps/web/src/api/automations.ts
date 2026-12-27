import type { Automation, AutomationRun } from "@/sessions/automationsModel";
import { api } from "./http";

const enc = encodeURIComponent;

export const automationsApi = {
    list: () => api<Automation[]>("/v2/automations"),
    get: (id: string) => api<Automation>(`/v2/automations/${enc(id)}`),
    create: (body: Record<string, unknown>) => api<Automation>("/v2/automations", { body }),
    update: (id: string, body: Record<string, unknown>) => api<Automation>(`/v2/automations/${enc(id)}`, { method: "PATCH", body }),
    remove: (id: string) => api<unknown>(`/v2/automations/${enc(id)}`, { method: "DELETE" }),
    pause: (id: string) => api<Automation>(`/v2/automations/${enc(id)}/pause`, { method: "POST" }),
    resume: (id: string) => api<Automation>(`/v2/automations/${enc(id)}/resume`, { method: "POST" }),
    runNow: (id: string) => api<{ run: AutomationRun }>(`/v2/automations/${enc(id)}/run-now`, { method: "POST" }),
    runs: (id: string, limit = 20) => api<{ runs: AutomationRun[]; nextCursor: string | null }>(`/v2/automations/${enc(id)}/runs?limit=${limit}`),
};
