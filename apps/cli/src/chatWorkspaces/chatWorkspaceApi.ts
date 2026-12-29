import axios from 'axios';

import {
  ChatWorkspaceConflictResponseSchema,
  ChatWorkspaceFilesResponseSchema,
  ChatWorkspacePutResponseSchema,
  type ChatWorkspaceFilesResponse,
  type ChatWorkspacePutResponse,
} from '@halohive/protocol';

import { resolveServerHttpBaseUrl } from '@/api/client/serverHttpBaseUrl';

import type { PushWrite } from './chatWorkspaceModel';

export type ChatWorkspacePutResult =
  | { status: 'ok'; response: ChatWorkspacePutResponse }
  | { status: 'conflict'; paths: string[] };

/** What the sync needs from the server. Network failures throw; the caller falls back to the local mirror. */
export type ChatWorkspaceApi = {
  create?(slug: string): Promise<void>;
  files(slug: string): Promise<ChatWorkspaceFilesResponse | null>;
  put(slug: string, writes: readonly PushWrite[]): Promise<ChatWorkspacePutResult>;
};

export function createChatWorkspaceHttpApi(opts: { token: () => string; baseUrl?: () => string; timeoutMs?: number }): ChatWorkspaceApi {
  const base = () => (opts.baseUrl ?? resolveServerHttpBaseUrl)();
  const config = () => ({
    headers: { Authorization: `Bearer ${opts.token()}`, 'Content-Type': 'application/json' },
    timeout: opts.timeoutMs ?? 15_000,
    signal: AbortSignal.timeout(opts.timeoutMs ?? 15_000),
    validateStatus: () => true,
  });
  const url = (slug: string) => `${base()}/v1/chat-workspaces/${encodeURIComponent(slug)}/files`;
  return {
    async create(slug) {
      const res = await axios.post(`${base()}/v1/chat-workspaces`, { name: slug, slug }, config());
      if (![200, 201, 409].includes(res.status)) throw new Error(`Create workspace: HTTP ${res.status}`);
    },
    async files(slug) {
      const res = await axios.get(url(slug), config());
      if (res.status === 404) return null;
      if (res.status !== 200) throw new Error(`GET chat workspace ${slug}: HTTP ${res.status}`);
      return ChatWorkspaceFilesResponseSchema.parse(res.data);
    },
    async put(slug, writes) {
      const res = await axios.put(url(slug), { files: writes }, config());
      if (res.status === 409) {
        const parsed = ChatWorkspaceConflictResponseSchema.safeParse(res.data);
        return { status: 'conflict', paths: parsed.success ? parsed.data.conflicts.map((c) => c.path) : [] };
      }
      if (res.status !== 200) throw new Error(`PUT chat workspace ${slug}: HTTP ${res.status}`);
      return { status: 'ok', response: ChatWorkspacePutResponseSchema.parse(res.data) };
    },
  };
}
