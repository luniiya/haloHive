import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { chatWorkspaceSeedFiles, chatWorkspaceSlugFromName, isChatWorkspaceSlug } from '@halohive/protocol';

import type { ChatWorkspaceApi } from './chatWorkspaceApi';
import { readMirror, writeMirrorFile } from './chatWorkspaceMirror';
import { chatDataRoot, mergeAppendOnly, mirrorDir, mirrorsRoot } from './chatWorkspaceModel';
import { syncChatWorkspace } from './chatWorkspaceSync';
import { agentName, parseLegacyMeta, type Agent } from './localChatModel';

export type Chat = {
  id: string;
  workspace: string;
  directory: string;
  title: string;
  chatIcon?: string;
  created: string;
  agent?: Agent;
  pinned: boolean;
  started: boolean;
};

const legacyId = /^[a-f0-9]{8}$/i;
export const isLegacyChat = (chat: Chat) => legacyId.test(chat.id);
const chatId = /^chat-[\w.-]+$/;
const metadata = '.hh-chat.json';

export async function directories(dir: string): Promise<string[]> {
  try {
    return (await fs.readdir(dir, { withFileTypes: true })).filter(e => e.isDirectory()).map(e => e.name).sort();
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw error;
  }
}

export async function ensureDirectory(dir: string) {
  await fs.mkdir(dir, { recursive: true });
  if (!(await fs.lstat(dir)).isDirectory()) throw new Error('Expected a local directory');
}

async function readText(file: string) {
  const stat = await fs.lstat(file).catch(() => null);
  return stat?.isFile() ? fs.readFile(file, 'utf8').catch(() => '') : '';
}

async function describe(root: string, workspace: string, relative: string): Promise<Chat> {
  const dir = path.join(root, relative);
  const id = path.basename(dir);
  const legacy = parseLegacyMeta(await readText(path.join(dir, '.lmchatty-meta')));
  const raw = await readText(path.join(dir, metadata));
  let saved: Partial<Chat> = {};
  try { saved = JSON.parse(raw || '{}') ?? {}; } catch { /* Fall back to the folder. */ }
  // Match a real child entry. A title can be renamed, contain separators or point at a symlink.
  let child: string | undefined;
  if (legacyId.test(id)) {
    const children = await directories(dir);
    child = children.find(name => name === (legacy.directory || legacy.title));
    if (!child && !legacy.directory && !legacy.title && children.length === 1) child = children[0];
  }
  const date = new Date(typeof saved.created === 'string' ? saved.created : NaN);
  return {
    id, workspace: legacy.workspace && isChatWorkspaceSlug(legacy.workspace) ? legacy.workspace : workspace,
    directory: child ? path.join(relative, child) : relative,
    title: legacy.title || (typeof saved.title === 'string' && saved.title) || child || id,
    chatIcon: legacy.chatIcon,
    created: legacy.created ?? (date.getTime() > 0 ? date : (await fs.stat(dir)).mtime).toISOString(),
    agent: agentName(saved.agent) ?? legacy.agent,
    pinned: legacy.pinned,
    started: typeof saved.started === 'boolean' ? saved.started : legacy.started,
  };
}

// Scan live so new and renamed lmchatty conversations appear without reimporting.
export async function discoverChats(home: string) {
  const root = chatDataRoot(home);
  const chats: Chat[] = [];
  for (const name of await directories(root)) {
    const isChat = legacyId.test(name) || chatId.test(name);
    if (!isChat && !isChatWorkspaceSlug(name)) continue;
    const dir = path.join(root, name);
    const nested = (await directories(dir)).filter(id => chatId.test(id));
    // A valid slug can itself look like an ID. Explicit chat metadata wins.
    if (isChat && (!nested.length || await readText(path.join(dir, '.lmchatty-meta')) || await readText(path.join(dir, metadata)))) {
      chats.push(await describe(root, 'default', name));
    } else if (isChatWorkspaceSlug(name)) {
      for (const id of nested) chats.push(await describe(root, name, path.join(name, id)));
    }
  }
  return chats.sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.created.localeCompare(a.created));
}

async function writeJson(file: string, value: unknown) {
  const tmp = file + '.' + randomUUID() + '.tmp';
  await fs.writeFile(tmp, JSON.stringify(value, null, 2) + '\n', { mode: 0o600, flag: 'wx' });
  await fs.rename(tmp, file);
}

export async function indexChats(home: string) {
  await ensureDirectory(chatDataRoot(home));
  const chats = await discoverChats(home);
  await writeJson(path.join(chatDataRoot(home), '_index.json'), chats);
  return chats;
}

export async function newChat(home: string, workspace: string, title?: string): Promise<Chat> {
  if (!isChatWorkspaceSlug(workspace)) throw new Error('Invalid workspace');
  const root = chatDataRoot(home);
  if ((legacyId.test(workspace) || chatId.test(workspace)) &&
      (await discoverChats(home)).some(chat => chat.id === workspace)) {
    throw new Error('Workspace name conflicts with an existing chat');
  }
  const parent = workspace === 'default' ? root : path.join(root, workspace);
  await ensureDirectory(parent);
  const created = new Date().toISOString();
  const id = 'chat-' + created.slice(0, 16).replace(/[-:]/g, '').replace('T', '-') + '-' + randomUUID().slice(0, 8);
  const dir = path.join(parent, id);
  await fs.mkdir(dir, { mode: 0o700 });
  return { id, workspace, directory: path.relative(root, dir), title: title?.trim() || id, created, pinned: false, started: false };
}

export async function saveChat(home: string, chat: Chat, agent: Agent, started: boolean) {
  const dir = legacyId.test(chat.id) ? chat.id : chat.directory;
  await writeJson(path.join(chatDataRoot(home), dir, metadata), { title: chat.title, created: chat.created, agent, started });
}

export async function prepareMirror(home: string, slug: string) {
  await ensureDirectory(mirrorsRoot(home));
  const dir = mirrorDir(home, slug);
  await ensureDirectory(dir);
  return dir;
}

export async function importTemplates(home: string, api: ChatWorkspaceApi, log?: (message: string, error?: unknown) => void) {
  const root = path.join(home, '.config', 'lmchatty', 'templates');
  const imported = [];
  const seen = new Set<string>();
  for (const name of await directories(root)) {
    const slug = chatWorkspaceSlugFromName(name);
    if (!slug || seen.has(slug)) throw new Error('Invalid or duplicate template slug for ' + name);
    seen.add(slug);
    const files = await readMirror(path.join(root, name));
    const dir = await prepareMirror(home, slug);
    const local = await readMirror(dir);
    for (const [file, { content }] of files) {
      const current = local.get(file)?.content;
      const starter = chatWorkspaceSeedFiles(slug === 'default' ? 'Default' : slug).find(f => f.path === file);
      const next = current && current !== starter?.content ? mergeAppendOnly(current, content) : content;
      if (next !== current) await writeMirrorFile(dir, file, next);
    }
    const outcome = await syncChatWorkspace({ homeDir: home, slug, api, log, importPaths: new Set(files.keys()) });
    imported.push({ slug, outcome });
  }
  return imported;
}
