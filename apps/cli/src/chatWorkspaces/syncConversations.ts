import { createHash } from 'node:crypto';
import path from 'node:path';
import axios from 'axios';
import { DIRECT_SESSION_LINK_TAG_PREFIX } from '@halohive/protocol';

import { resolveServerHttpBaseUrl } from '@/api/client/serverHttpBaseUrl';
import { readCredentials, readSettings } from '@/persistence';
import { updateSessionMetadataWithRetry } from '@/session/metadata/updateSessionMetadataWithRetry';
import { getOrCreateSessionByTag } from '@/session/transport/http/sessionsHttp';
import { chatDataRoot } from './chatWorkspaceModel';
import type { Chat } from './localChats';

export async function syncConversations(home: string, chats: readonly Chat[]) {
  const credentials = await readCredentials();
  if (!credentials) throw new Error('No credentials for the active server');
  const { machineId } = await readSettings();
  let created = 0;
  for (const chat of chats) {
    // Historical links preserve dates and leave archived sessions alone on replay.
    // The title and working subdirectory can change without changing identity.
    const identity = JSON.stringify(['lmchatty', chat.workspace, chat.id]);
    const tag = DIRECT_SESSION_LINK_TAG_PREFIX + createHash('sha256').update(identity).digest('hex');
    const createdAt = Date.parse(chat.created);
    const result = await getOrCreateSessionByTag({
      credentials, tag, agentState: null, sourceCreatedAtMs: createdAt, sourceUpdatedAtMs: createdAt,
      metadata: {
        ...(chat.chatIcon ? { chatIcon: chat.chatIcon } : {}),
        kind: 'chat', chatWorkspace: chat.workspace, name: chat.title, title: chat.title,
        flavor: chat.agent, agentId: chat.agent, machineId, homeDir: home,
        path: path.join(chatDataRoot(home), chat.directory), pinned: chat.pinned, createdAt,
      },
    });
    if (result.created) created++;
    else if (chat.chatIcon) {
      await updateSessionMetadataWithRetry({
        token: credentials.token, credentials, sessionId: result.session.id, rawSession: result.session,
        updater: meta => meta.chatIcon == null ? { ...meta, chatIcon: chat.chatIcon } : meta,
      });
    }
    if (chat.pinned) {
      const id = encodeURIComponent(result.session.id);
      await axios.put(`${resolveServerHttpBaseUrl()}/v2/session-organization/pins/${id}`, { pinned: true }, {
        headers: { Authorization: `Bearer ${credentials.token}` }, timeout: 15_000,
      });
    }
  }
  return { synced: chats.length, created };
}
