import { api } from "./http";

/** A chat workspace: shared `AGENTS.md`, `CLAUDE.md` and `memory/` for every chat in it, synced to every machine. */
export type ChatWorkspace = {
    slug: string;
    name: string;
    createdAt: number;
    updatedAt: number;
    revision: string;
    fileCount: number;
    bytes: number;
};

export type ChatWorkspaceFile = { path: string; content: string; hash: string; size: number; updatedAt: number };

/** `baseHash` guards the write: the server refuses it (409 `conflict`) when the file changed since. */
export type ChatWorkspaceWrite = { path: string; content: string | null; baseHash?: string | null };

const files = (slug: string) => `/v1/chat-workspaces/${encodeURIComponent(slug)}/files`;

export const chatWorkspacesApi = {
    list: () => api<{ workspaces: ChatWorkspace[] }>("/v1/chat-workspaces").then((r) => r.workspaces),
    create: (name: string) => api<{ workspace: ChatWorkspace }>("/v1/chat-workspaces", { body: { name } }).then((r) => r.workspace),
    files: (slug: string) => api<{ workspace: ChatWorkspace; files: ChatWorkspaceFile[] }>(files(slug)),
    write: (slug: string, writes: ChatWorkspaceWrite[]) =>
        api<{ workspace: ChatWorkspace; files: { path: string; hash: string | null; updatedAt: number }[] }>(files(slug), { method: "PUT", body: { files: writes } }),
    remove: (slug: string) => api<{ ok: true }>(`/v1/chat-workspaces/${encodeURIComponent(slug)}`, { method: "DELETE" }),
};
