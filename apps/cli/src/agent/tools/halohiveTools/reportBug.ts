import { randomUUID } from 'node:crypto';
import axios from 'axios';

import { resolveServerHttpBaseUrl } from '@/api/client/serverHttpBaseUrl';

/** Bugs live in the account's key-value store; the web app's Bugs page reads the same prefix. */
export const BUG_KEY_PREFIX = 'bug/';

export type BugReport = Readonly<{ title: string; description?: string }>;
export type BugOrigin = Readonly<{ sessionId?: string | null; directory?: string | null; host?: string | null }>;

export async function reportBug(
  params: Readonly<{ token: string; bug: BugReport; origin?: BugOrigin }>,
): Promise<Readonly<{ id: string }>> {
  const createdAt = Date.now();
  const id = `${createdAt.toString(36)}-${randomUUID().slice(0, 8)}`;
  const record = {
    title: params.bug.title.trim(),
    description: params.bug.description?.trim() ?? '',
    sessionId: params.origin?.sessionId ?? null,
    directory: params.origin?.directory ?? null,
    host: params.origin?.host ?? null,
    createdAt,
    done: false,
  };
  await axios.post(
    `${resolveServerHttpBaseUrl()}/v1/kv`,
    { mutations: [{ key: `${BUG_KEY_PREFIX}${id}`, value: Buffer.from(JSON.stringify(record)).toString('base64'), version: -1 }] },
    { headers: { Authorization: `Bearer ${params.token}` }, timeout: 15_000 },
  );
  return { id };
}
