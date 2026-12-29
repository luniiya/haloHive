import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  chatWorkspaceContentHash,
  chatWorkspaceRevision,
  chatWorkspaceSeedFiles,
  type ChatWorkspaceFilesResponse,
} from '@halohive/protocol';

import type { ChatWorkspaceApi } from './chatWorkspaceApi';
import { mirrorDir } from './chatWorkspaceModel';
import { linkChatDirectory, readManifest, readMirror, writeMirrorFile } from './chatWorkspaceMirror';
import { createChatWorkspaceSyncer, syncChatWorkspace } from './chatWorkspaceSync';

/** An in-memory server with the same guard rules as the real one. */
function fakeServer(seedName = 'Default') {
  const files = new Map(chatWorkspaceSeedFiles(seedName).map((f) => [f.path, f.content]));
  const state = { offline: false, puts: 0, beforePut: null as null | (() => void) };
  const response = (): ChatWorkspaceFilesResponse => {
    const list = [...files].map(([p, c]) => ({ path: p, content: c, hash: chatWorkspaceContentHash(c), size: c.length, updatedAt: 1 }));
    return {
      workspace: { slug: 'default', name: seedName, createdAt: 1, updatedAt: 1, revision: chatWorkspaceRevision(list), fileCount: list.length, bytes: 0 },
      files: list,
    };
  };
  const api: ChatWorkspaceApi = {
    async files(slug) {
      if (state.offline) throw new Error('ECONNREFUSED');
      return slug === 'default' ? response() : null;
    },
    async put(_slug, writes) {
      if (state.offline) throw new Error('ECONNREFUSED');
      state.beforePut?.();
      state.beforePut = null;
      state.puts++;
      const hashOf = (p: string) => (files.has(p) ? chatWorkspaceContentHash(files.get(p)!) : null);
      const conflicts = writes.filter((w) => hashOf(w.path) !== w.baseHash).map((w) => w.path);
      if (conflicts.length) return { status: 'conflict', paths: conflicts };
      for (const w of writes) {
        if (w.content === null) files.delete(w.path);
        else files.set(w.path, w.content);
      }
      return { status: 'ok', response: { workspace: response().workspace, files: writes.map((w) => ({ path: w.path, hash: hashOf(w.path), updatedAt: 2 })) } };
    },
  };
  return { api, files, state };
}

let home: string;
beforeEach(async () => {
  home = await fs.mkdtemp(path.join(os.tmpdir(), 'chat-ws-'));
});
afterEach(async () => {
  await fs.rm(home, { recursive: true, force: true });
});

const dir = () => mirrorDir(home, 'default');
const read = (rel: string) => fs.readFile(path.join(dir(), rel), 'utf8');

describe('syncChatWorkspace', () => {
  it('pulls the workspace into a fresh mirror and records the base', async () => {
    const server = fakeServer();
    expect(await syncChatWorkspace({ homeDir: home, slug: 'default', api: server.api })).toBe('synced');
    expect(await read('CLAUDE.md')).toBe('@AGENTS.md\n');
    expect(await read('AGENTS.md')).toContain('Persistent Memory Protocol');
    expect(Object.keys((await readManifest(dir())).base).sort()).toEqual(['AGENTS.md', 'CLAUDE.md', 'memory/INDEX.md']);
    expect(server.state.puts).toBe(0);
  });

  it('pushes local notes and pulls notes written on another machine', async () => {
    const server = fakeServer();
    await syncChatWorkspace({ homeDir: home, slug: 'default', api: server.api });
    await writeMirrorFile(dir(), 'memory/user/tea.md', 'likes tea\n');
    server.files.set('memory/user/coffee.md', 'hates coffee\n');
    expect(await syncChatWorkspace({ homeDir: home, slug: 'default', api: server.api })).toBe('synced');
    expect(server.files.get('memory/user/tea.md')).toBe('likes tea\n');
    expect(await read('memory/user/coffee.md')).toBe('hates coffee\n');
    // Nothing left to do on the next run.
    const puts = server.state.puts;
    await syncChatWorkspace({ homeDir: home, slug: 'default', api: server.api });
    expect(server.state.puts).toBe(puts);
  });

  it('merges an index edited on two machines without losing a line', async () => {
    const server = fakeServer();
    await syncChatWorkspace({ homeDir: home, slug: 'default', api: server.api });
    await writeMirrorFile(dir(), 'memory/INDEX.md', '# Memory index\n\n- [tea](user/tea.md)\n');
    server.files.set('memory/INDEX.md', '# Memory index\n\n- [cat](user/cat.md)\n');
    await syncChatWorkspace({ homeDir: home, slug: 'default', api: server.api });
    const merged = '# Memory index\n\n- [cat](user/cat.md)\n- [tea](user/tea.md)\n';
    expect(server.files.get('memory/INDEX.md')).toBe(merged);
    expect(await read('memory/INDEX.md')).toBe(merged);
  });

  it('retries when the server changes between reading and writing', async () => {
    const server = fakeServer();
    await syncChatWorkspace({ homeDir: home, slug: 'default', api: server.api });
    await writeMirrorFile(dir(), 'memory/INDEX.md', '# Memory index\n\n- mine\n');
    server.state.beforePut = () => server.files.set('memory/INDEX.md', '# Memory index\n\n- racing\n');
    expect(await syncChatWorkspace({ homeDir: home, slug: 'default', api: server.api })).toBe('synced');
    expect(server.files.get('memory/INDEX.md')).toBe('# Memory index\n\n- racing\n- mine\n');
  });

  it('works offline from the local mirror and catches up later', async () => {
    const server = fakeServer();
    server.state.offline = true;
    expect(await syncChatWorkspace({ homeDir: home, slug: 'default', api: server.api })).toBe('offline');
    expect(await read('CLAUDE.md')).toBe('@AGENTS.md\n');
    await writeMirrorFile(dir(), 'memory/offline.md', 'written on a plane\n');
    expect(await syncChatWorkspace({ homeDir: home, slug: 'default', api: server.api })).toBe('offline');
    expect(await read('memory/offline.md')).toBe('written on a plane\n');

    server.state.offline = false;
    server.files.set('AGENTS.md', 'edited on the server\n');
    expect(await syncChatWorkspace({ homeDir: home, slug: 'default', api: server.api })).toBe('synced');
    expect(server.files.get('memory/offline.md')).toBe('written on a plane\n');
    // The offline seed was never edited, so the server's copy wins as is.
    expect(await read('AGENTS.md')).toBe('edited on the server\n');
  });

  it('skips symlinks and files with unsafe names in the mirror', async () => {
    const server = fakeServer();
    await syncChatWorkspace({ homeDir: home, slug: 'default', api: server.api });
    const outside = path.join(home, 'secret.md');
    await fs.writeFile(outside, 'secret');
    await fs.symlink(outside, path.join(dir(), 'memory', 'leak.md'));
    await fs.writeFile(path.join(dir(), 'memory', 'run.sh'), 'echo');
    await fs.writeFile(path.join(dir(), 'memory', 'bin.md'), Buffer.from([0xff, 0xfe, 0x00]));
    await syncChatWorkspace({ homeDir: home, slug: 'default', api: server.api });
    expect([...server.files.keys()].sort()).toEqual(['AGENTS.md', 'CLAUDE.md', 'memory/INDEX.md']);
  });
});

describe('writeMirrorFile', () => {
  it('refuses traversal and writing through a symlinked folder', async () => {
    const mirror = dir();
    await fs.mkdir(mirror, { recursive: true });
    await expect(writeMirrorFile(mirror, '../escape.md', 'x')).rejects.toThrow(/Refusing/);
    await expect(writeMirrorFile(mirror, 'memory/../../escape.md', 'x')).rejects.toThrow(/Refusing/);
    const outside = await fs.mkdtemp(path.join(home, 'outside-'));
    await fs.symlink(outside, path.join(mirror, 'memory'));
    await expect(writeMirrorFile(mirror, 'memory/a.md', 'x')).rejects.toThrow(/write through/);
    expect(await fs.readdir(outside)).toEqual([]);
  });
});

describe('linkChatDirectory and the syncer', () => {
  it('links a new chat to the shared workspace files and memory', async () => {
    const server = fakeServer();
    const syncer = createChatWorkspaceSyncer({ homeDir: home, api: server.api });
    const chat = path.join(home, '.config', 'lmchattydata', 'chat-1');
    await fs.mkdir(chat, { recursive: true });
    expect(await syncer.prepare(chat)).toEqual({ slug: 'default', outcome: 'synced' });
    expect(await fs.readFile(path.join(chat, 'CLAUDE.md'), 'utf8')).toBe('@AGENTS.md\n');
    expect((await fs.lstat(path.join(chat, 'memory'))).isSymbolicLink()).toBe(true);

    // A note written from the chat lands in the shared mirror.
    await fs.writeFile(path.join(chat, 'memory', 'from-chat.md'), 'hi\n');
    expect((await readMirror(dir())).get('memory/from-chat.md')?.content).toBe('hi\n');

    // A second chat sees it, and preparing again changes nothing.
    const chat2 = path.join(home, '.config', 'lmchattydata', 'chat-2');
    await fs.mkdir(chat2);
    await syncer.prepare(chat2);
    await syncer.prepare(chat2);
    expect(await fs.readFile(path.join(chat2, 'memory', 'from-chat.md'), 'utf8')).toBe('hi\n');
    expect(server.files.get('memory/from-chat.md')).toBe('hi\n');
    expect(await syncer.prepare(path.join(home, 'code'))).toBeNull();
  });

  it('pushes a scheduled change once the files settle, and syncs every mirror on demand', async () => {
    const server = fakeServer();
    const syncer = createChatWorkspaceSyncer({ homeDir: home, api: server.api, debounceMs: 1000 });
    await syncer.sync('default');
    await writeMirrorFile(dir(), 'memory/late.md', 'late\n');
    vi.useFakeTimers();
    try {
      syncer.schedule('default');
      syncer.schedule('default');
      syncer.schedule('_workspaces');
      await vi.advanceTimersByTimeAsync(1000);
    } finally {
      vi.useRealTimers();
    }
    await syncer.sync('default');
    expect(server.files.get('memory/late.md')).toBe('late\n');

    server.files.set('memory/remote.md', 'from elsewhere\n');
    await syncer.syncAll();
    expect(await read('memory/remote.md')).toBe('from elsewhere\n');
    syncer.stop();
  });

  it('leaves real files in a chat folder alone', async () => {
    const chat = path.join(home, 'chat');
    await fs.mkdir(chat);
    await fs.writeFile(path.join(chat, 'AGENTS.md'), 'my own');
    await fs.mkdir(path.join(dir(), 'memory'), { recursive: true });
    await fs.writeFile(path.join(dir(), 'AGENTS.md'), 'shared');
    await linkChatDirectory(chat, dir());
    expect(await fs.readFile(path.join(chat, 'AGENTS.md'), 'utf8')).toBe('my own');
    expect((await fs.lstat(path.join(chat, 'memory'))).isSymbolicLink()).toBe(true);
  });
});
