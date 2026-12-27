import { api } from "./http";

export type Account = { id: string; username: string; displayName: string | null; email?: string | null; isAdmin: boolean };
export type RegistrationMode = "closed" | "open";
export type SetupStatus = { needsSetup: boolean; registration: RegistrationMode };
type TokenResponse = { token: string; account: Account };

const client = { kind: "web", label: "haloHive web" };

export const authApi = {
    setupStatus: () => api<SetupStatus>("/v1/auth/setup-status", { auth: false }),
    setup: (username: string, password: string) =>
        api<TokenResponse>("/v1/auth/setup", { body: { username, password, client }, auth: false }),
    login: (username: string, password: string) =>
        api<TokenResponse>("/v1/auth/login", { body: { username, password, client }, auth: false }),
    register: (username: string, password: string) =>
        api<TokenResponse>("/v1/auth/register", { body: { username, password, client }, auth: false }),
    me: () => api<Account & { authSessionId: string }>("/v1/auth/me"),
    logout: () => api<{ ok: true }>("/v1/auth/logout", { body: {} }),
};
