import { chatWorkspaceContentHash, chatWorkspaceSeedFiles } from '@halohive/protocol';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { runChat } from './chatCommand';
import type { ChatWorkspaceApi } from './chatWorkspaceApi';
import { chatDataRoot, mirrorDir } from './chatWorkspaceModel';
import { discoverChats } from './localChats';
import type { Agent } from './localChatModel';

let home: string;
let root: string;
beforeEach(async () => {
  home = await fs.mkdtemp(path.join(os.tmpdir(), 'chat-'));
  root = chatDataRoot(home);
});
afterEach(async () => { await fs.rm(home, { recursive: true, force: true }); });

function setup() {
  const files = vi.fn<ChatWorkspaceApi['files']>().mockRejectedValue(new Error('ENETUNREACH'));
  const api = { files, put: vi.fn(), create: vi.fn() };
  const deps = {
    home, syncConversations: vi.fn(), api: vi.fn(async () => api), print: vi.fn(),
    installedAgents: vi.fn(async () => new Map<Agent, string>([['claude', 'claude'], ['codex', 'codex']])),
    launch: vi.fn(async (_binary: string, _args: string[], _cwd: string) => 0),
    pick: vi.fn(),
  };
  return { deps, api, run: (...args: string[]) => runChat(args, deps) };
}

it('indexes renamed, metadata-only and nested chats, preserving original files and refreshing list live', async () => {
  const { deps, run } = setup();
  const dir = path.join(root, 'abcd1234');
  await fs.mkdir(path.join(dir, 'Original'), { recursive: true });
  const meta = path.join(dir, '.lmchatty-meta');
  const raw = 'title=A=B\ndirectory=Original\ncreated=1700000000\nengine=codex\npinned=true\n';
  await fs.writeFile(meta, raw);
  await fs.mkdir(path.join(root, 'deadbeef'));
  await fs.writeFile(path.join(root, 'deadbeef', '.lmchatty-meta'), 'title=Archived');
  await fs.mkdir(path.join(root, 'study', 'chat-2'), { recursive: true });
  await fs.mkdir(path.join(root, '_workspaces', 'chat-hidden'), { recursive: true });
  await fs.symlink(dir, path.join(root, 'chat-link'));
  await run('import', 'conversations', '--offline');
  expect(deps.syncConversations).not.toHaveBeenCalled();
  const index = JSON.parse(await fs.readFile(path.join(root, '_index.json'), 'utf8'));
  expect(index).toHaveLength(3);
  expect(index[0]).toMatchObject({ title: 'A=B', created: '2023-11-14T22:13:20.000Z', agent: 'codex', directory: path.join('abcd1234', 'Original') });
  expect(index).toContainEqual(expect.objectContaining({ workspace: 'study', id: 'chat-2' }));
  expect(index).toContainEqual(expect.objectContaining({ title: 'Archived' }));
  expect(await fs.readFile(meta, 'utf8')).toBe(raw);
  expect((await fs.readdir(dir)).sort()).toEqual(['.lmchatty-meta', 'Original']);
  await fs.mkdir(path.join(root, 'chat-fresh'));
  await run('--list');
  expect(JSON.parse(deps.print.mock.calls.at(-1)![0])).toHaveLength(4);
  expect(deps.api).not.toHaveBeenCalled();
  expect(deps.installedAgents).not.toHaveBeenCalled();
});

it('starts offline with links, remembers the agent and resumes in the same folder', async () => {
  const { run, api, deps } = setup();
  await run('--new', '--workspace', 'study', '--agent', 'claude', '--title', '../Topic');
  const [chat] = await discoverChats(home);
  expect(chat).toMatchObject({ agent: 'claude', title: '../Topic', workspace: 'study' });
  const cwd = path.join(root, 'study', chat!.id);
  expect(deps.launch).toHaveBeenCalledWith('claude', [], cwd);
  for (const name of ['AGENTS.md', 'CLAUDE.md', 'memory']) {
    expect(await fs.realpath(path.join(cwd, name))).toBe(path.join(mirrorDir(home, 'study'), name));
  }
  expect(api.files).toHaveBeenCalledTimes(2);
  await run('--resume', chat!.id);
  expect(deps.launch).toHaveBeenLastCalledWith('claude', ['--continue'], cwd);
});

it('uses the legacy working directory and preserves existing instructions', async () => {
  const { run, deps } = setup();
  const dir = path.join(root, '1234abcd');
  const cwd = path.join(dir, 'Old name');
  await fs.mkdir(cwd, { recursive: true });
  await fs.writeFile(path.join(dir, '.lmchatty-meta'), 'title=New\ndirectory=Old name\nengine=codex');
  await fs.writeFile(path.join(cwd, 'AGENTS.md'), 'existing');
  await run('--resume', '1234abcd');
  expect(deps.launch).toHaveBeenCalledWith('codex', ['resume', '--last'], cwd);
  expect(await fs.readFile(path.join(cwd, 'AGENTS.md'), 'utf8')).toBe('existing');
});

it('rejects unsafe workspaces and unavailable agents before writing', async () => {
  const { run } = setup();
  await expect(run('--new', '--agent', 'claude', '--workspace', '../escape')).rejects.toThrow();
  await expect(run('--new', '--agent', 'unknown')).rejects.toThrow();
  expect(await fs.readdir(home)).toEqual([]);
});

it('imports only allowed template files offline, then creates and pushes the missing workspace online', async () => {
  const { run, api } = setup();
  const dir = path.join(home, '.config', 'lmchatty', 'templates', 'Study');
  await fs.mkdir(path.join(dir, 'memory', 'topic'), { recursive: true });
  await fs.writeFile(path.join(dir, 'memory', 'topic', 'one.md'), 'note');
  await fs.writeFile(path.join(dir, 'AGENTS.md'), 'instructions');
  await fs.writeFile(path.join(dir, 'CLAUDE.md'), '@AGENTS.md');
  await fs.symlink(path.join(dir, 'AGENTS.md'), path.join(dir, 'memory', 'skip.md'));
  await run('import');
  expect(await fs.readFile(path.join(mirrorDir(home, 'study'), 'memory/topic/one.md'), 'utf8')).toBe('note');
  const workspace = { slug: 'study', name: 'Study', createdAt: 1, updatedAt: 1, revision: 'r', fileCount: 0, bytes: 0 };
  const files = chatWorkspaceSeedFiles('Study').map(f => ({ ...f, hash: chatWorkspaceContentHash(f.content), size: f.content.length, updatedAt: 1 }));
  api.files.mockResolvedValueOnce(null).mockResolvedValue({ files, workspace });
  api.put.mockResolvedValue({ status: 'ok', response: { files: [], workspace } });
  await run('import', 'templates');
  expect(api.create).toHaveBeenCalledWith('study');
  expect(api.put.mock.calls[0]![1][0].content).toBe('instructions');
  expect(api.put.mock.calls[0]![1].map((w: { path: string }) => w.path)).toEqual(['AGENTS.md', 'CLAUDE.md', 'memory/topic/one.md']);
});

it('launches the picker selection and pushes edits even on nonzero exit', async () => {
  const { deps, api, run } = setup();
  deps.pick.mockResolvedValue({ workspace: 'default', agent: 'codex', title: 'Topic' });
  api.files.mockResolvedValue({ files: [], workspace: { slug: 'default', name: 'Default', createdAt: 1, updatedAt: 1, revision: 'r', fileCount: 0, bytes: 0 } });
  deps.launch.mockImplementation(async (_, __, cwd) => {
    await fs.writeFile(path.join(cwd, 'memory/test.md'), 'new');
    return 7;
  });
  expect(await run()).toBe(7);
  expect(api.put).toHaveBeenCalledWith('default', [{ path: 'memory/test.md', content: 'new', baseHash: null }]);
});
