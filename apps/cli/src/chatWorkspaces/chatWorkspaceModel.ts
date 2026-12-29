import path from 'node:path';

import { CHAT_WORKSPACE_DEFAULT_SLUG, isChatWorkspaceSlug } from '@halohive/protocol';

/**
 * Chats run in `<home>/.config/lmchattydata/<chat-id>` (default workspace) or `<home>/.config/lmchattydata/<slug>/<chat-id>`.
 * Each machine keeps a mirror of every workspace it used in `<home>/.config/lmchattydata/_workspaces/<slug>/`.
 */
export const CHAT_DATA_DIR = path.join('.config', 'lmchattydata');
export const MIRROR_DIR_NAME = '_workspaces';
/** Last synced hash per file. Hidden, so the path rules never let it sync. */
export const SYNC_MANIFEST_NAME = '.halohive-sync.json';

export const chatDataRoot = (homeDir: string) => path.join(homeDir, CHAT_DATA_DIR);
export const mirrorsRoot = (homeDir: string) => path.join(chatDataRoot(homeDir), MIRROR_DIR_NAME);
export const mirrorDir = (homeDir: string, slug: string) => path.join(mirrorsRoot(homeDir), slug);

const CHAT_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

/** The workspace a chat folder belongs to, or null when the folder is not a chat. */
export function chatWorkspaceForDirectory(directory: string, homeDir: string): { slug: string; chatDir: string } | null {
  const root = chatDataRoot(path.resolve(homeDir));
  const chatDir = path.resolve(directory);
  const rel = path.relative(root, chatDir);
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) return null;
  const parts = rel.split(path.sep);
  if (!parts.every((p) => CHAT_ID_RE.test(p))) return null;
  if (parts.length === 1) return parts[0] === MIRROR_DIR_NAME ? null : { slug: CHAT_WORKSPACE_DEFAULT_SLUG, chatDir };
  if (parts.length === 2 && isChatWorkspaceSlug(parts[0]!)) return { slug: parts[0]!, chatDir };
  return null;
}

export type FileState = Readonly<{ hash: string; content: string }>;
export type FileWrite = Readonly<{ path: string; content: string | null }>;
export type PushWrite = Readonly<{ path: string; content: string | null; baseHash: string | null }>;

export type SyncPlan = {
  /** Changes to apply to the local mirror. */
  local: FileWrite[];
  /** Changes to send, each guarded by the server hash it was planned against. */
  push: PushWrite[];
};

/**
 * Notes are append-only by protocol, so two edits of one file are merged by keeping every line of both: the server
 * copy first, then the local lines it does not have yet. When one side only added to the end, that side wins as is.
 */
export function mergeAppendOnly(server: string, local: string): string {
  if (local.startsWith(server)) return local;
  if (server.startsWith(local)) return server;
  const have = new Set(server.split('\n'));
  const extra = local.split('\n').filter((line) => line.trim() !== '' && !have.has(line));
  if (extra.length === 0) return server;
  return `${server}${server.endsWith('\n') ? '' : '\n'}${extra.join('\n')}\n`;
}

/**
 * Three-way plan between the local mirror, the server and the hashes both had at the last sync (`base`).
 * A side that did not move takes the other side's change; when both moved the contents are merged and nothing
 * is lost (a delete never beats an edit).
 */
export function planSync(
  local: ReadonlyMap<string, FileState>,
  remote: ReadonlyMap<string, FileState>,
  base: Readonly<Record<string, string>>,
): SyncPlan {
  const plan: SyncPlan = { local: [], push: [] };
  const paths = [...new Set([...local.keys(), ...remote.keys(), ...Object.keys(base)])].sort();
  for (const p of paths) {
    const l = local.get(p) ?? null;
    const r = remote.get(p) ?? null;
    const b = base[p] ?? null;
    if ((l?.hash ?? null) === (r?.hash ?? null)) continue;
    const localMoved = (l?.hash ?? null) !== b;
    const remoteMoved = (r?.hash ?? null) !== b;
    if (!localMoved) {
      plan.local.push({ path: p, content: r?.content ?? null });
    } else if (!remoteMoved) {
      plan.push.push({ path: p, content: l?.content ?? null, baseHash: r?.hash ?? null });
    } else if (!l) {
      plan.local.push({ path: p, content: r!.content });
    } else if (!r) {
      plan.push.push({ path: p, content: l.content, baseHash: null });
    } else {
      const merged = mergeAppendOnly(r.content, l.content);
      if (merged !== l.content) plan.local.push({ path: p, content: merged });
      if (merged !== r.content) plan.push.push({ path: p, content: merged, baseHash: r.hash });
    }
  }
  return plan;
}

/** Splits writes into request-sized batches (by content size and count). */
export function batchWrites<T extends { content: string | null }>(writes: readonly T[], maxBytes: number, maxCount: number): T[][] {
  const batches: T[][] = [];
  let current: T[] = [];
  let size = 0;
  for (const w of writes) {
    const n = w.content ? Buffer.byteLength(w.content, 'utf8') : 0;
    if (current.length > 0 && (size + n > maxBytes || current.length >= maxCount)) {
      batches.push(current);
      current = [];
      size = 0;
    }
    current.push(w);
    size += n;
  }
  if (current.length > 0) batches.push(current);
  return batches;
}
