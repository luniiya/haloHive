import fs from 'node:fs';
import fsp from 'node:fs/promises';

import {
  CHAT_WORKSPACE_DEFAULT_SLUG,
  CHAT_WORKSPACE_MAX_WRITES_PER_REQUEST,
  chatWorkspaceContentHash,
  chatWorkspaceSeedFiles,
  isChatWorkspaceSlug,
} from '@halohive/protocol';

import type { ChatWorkspaceApi } from './chatWorkspaceApi';
import {
  batchWrites,
  chatWorkspaceForDirectory,
  mirrorDir,
  mirrorsRoot,
  planSync,
  SYNC_MANIFEST_NAME,
  type FileState,
} from './chatWorkspaceModel';
import { linkChatDirectory, readManifest, readMirror, writeManifest, writeMirrorFile } from './chatWorkspaceMirror';

export type ChatWorkspaceSyncOutcome = 'synced' | 'offline' | 'missing';

const PUSH_BATCH_BYTES = 1024 * 1024;
const MAX_ATTEMPTS = 3;

type Log = (message: string, error?: unknown) => void;

/**
 * One sync of a workspace mirror with the server: pull what changed there, push what changed here, merge what
 * changed on both. Offline (or any server error) leaves the mirror as it is; a mirror that does not exist yet is
 * seeded locally so a chat started offline still has its instructions and memory folder.
 */
export async function syncChatWorkspace(opts: { homeDir: string; slug: string; api: ChatWorkspaceApi; log?: Log; importPaths?: ReadonlySet<string> }): Promise<ChatWorkspaceSyncOutcome> {
  const dir = mirrorDir(opts.homeDir, opts.slug);
  await fsp.mkdir(dir, { recursive: true });
  try {
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      let remote = await opts.api.files(opts.slug);
      if (!remote && opts.importPaths && opts.api.create) {
        await opts.api.create(opts.slug);
        remote = await opts.api.files(opts.slug);
      }
      if (!remote) {
        await seedIfEmpty(dir, opts.slug);
        return 'missing';
      }
      const remoteFiles = new Map<string, FileState>(remote.files.map((f) => [f.path, { hash: f.hash, content: f.content }]));
      const manifest = await readManifest(dir);
      const local = await readMirror(dir);
      // A new server workspace contains starter instructions. Import over untouched
      // starters, while still merging any real edits on either side.
      if (opts.importPaths) {
        for (const seed of chatWorkspaceSeedFiles(remote.workspace.name)) {
          if (opts.importPaths.has(seed.path) && remoteFiles.get(seed.path)?.content === seed.content) {
            manifest.base[seed.path] = chatWorkspaceContentHash(seed.content);
          }
        }
      }
      const plan = planSync(local, remoteFiles, manifest.base);

      for (const w of plan.local) await writeMirrorFile(dir, w.path, w.content);

      // The base for the next sync is what the server holds after this one; a local edit made meanwhile then
      // shows up as a local change.
      const base: Record<string, string> = Object.fromEntries([...remoteFiles].map(([p, f]) => [p, f.hash]));
      let revision = remote.workspace.revision;
      let conflicted = false;
      for (const batch of batchWrites(plan.push, PUSH_BATCH_BYTES, CHAT_WORKSPACE_MAX_WRITES_PER_REQUEST)) {
        const res = await opts.api.put(opts.slug, batch);
        if (res.status === 'conflict') {
          conflicted = true;
          break;
        }
        for (const f of res.response.files) {
          if (f.hash) base[f.path] = f.hash;
          else delete base[f.path];
        }
        revision = res.response.workspace.revision;
      }
      await writeManifest(dir, { base, revision });
      if (!conflicted) return 'synced';
      opts.log?.(`[chat-workspaces] ${opts.slug}: server changed during sync, retrying (${attempt}/${MAX_ATTEMPTS})`);
    }
    return 'synced';
  } catch (error) {
    opts.log?.(`[chat-workspaces] ${opts.slug}: sync failed, using the local mirror`, error);
    await seedIfEmpty(dir, opts.slug);
    return 'offline';
  }
}

/** Seeds a never-synced mirror; the seeds go in the base so the first real sync simply takes the server's copy. */
async function seedIfEmpty(dir: string, slug: string): Promise<void> {
  if ((await readMirror(dir)).size > 0) return;
  const manifest = await readManifest(dir);
  if (Object.keys(manifest.base).length > 0) return;
  const name = slug === CHAT_WORKSPACE_DEFAULT_SLUG ? 'Default' : slug;
  const base: Record<string, string> = {};
  for (const f of chatWorkspaceSeedFiles(name)) {
    await writeMirrorFile(dir, f.path, f.content);
    base[f.path] = chatWorkspaceContentHash(f.content);
  }
  await writeManifest(dir, { base, revision: null });
}

export type ChatWorkspaceSyncer = {
  /** For a chat folder: sync its workspace (best effort) and link the shared files into it. Null for other folders. */
  prepare(directory: string): Promise<{ slug: string; outcome: ChatWorkspaceSyncOutcome } | null>;
  /** Sync one workspace now, after any sync of it that is already running. */
  sync(slug: string): Promise<ChatWorkspaceSyncOutcome>;
  /** Sync every workspace this machine has a mirror of. */
  syncAll(): Promise<void>;
  /** Sync a workspace a little after its files stop changing. */
  schedule(slug: string): void;
  /** Watch the mirrors and sync on change, plus a periodic sync to pick up other machines' edits. Idempotent. */
  start(): void;
  stop(): void;
};

export function createChatWorkspaceSyncer(opts: {
  homeDir: string;
  api: ChatWorkspaceApi;
  log?: Log;
  debounceMs?: number;
  intervalMs?: number;
}): ChatWorkspaceSyncer {
  const queues = new Map<string, Promise<ChatWorkspaceSyncOutcome>>();
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  let watcher: fs.FSWatcher | null = null;
  let interval: ReturnType<typeof setInterval> | null = null;
  let stopped = false;

  const sync = (slug: string) => {
    const prev = queues.get(slug) ?? Promise.resolve('synced' as const);
    const next = prev
      .catch(() => 'offline' as const)
      .then(() => syncChatWorkspace({ homeDir: opts.homeDir, slug, api: opts.api, log: opts.log }));
    queues.set(slug, next);
    void next.finally(() => {
      if (queues.get(slug) === next) queues.delete(slug);
    });
    return next;
  };

  const schedule = (slug: string) => {
    if (stopped || !isChatWorkspaceSlug(slug)) return;
    clearTimeout(timers.get(slug));
    const timer = setTimeout(() => {
      timers.delete(slug);
      void sync(slug).catch((error) => opts.log?.(`[chat-workspaces] ${slug}: scheduled sync failed`, error));
    }, opts.debounceMs ?? 5_000);
    timer.unref?.();
    timers.set(slug, timer);
  };

  const syncAll = async () => {
    let slugs: string[] = [];
    try {
      slugs = (await fsp.readdir(mirrorsRoot(opts.homeDir), { withFileTypes: true }))
        .filter((e) => e.isDirectory() && isChatWorkspaceSlug(e.name))
        .map((e) => e.name);
    } catch {
      return;
    }
    for (const slug of slugs) await sync(slug).catch(() => {});
  };

  return {
    sync,
    schedule,
    syncAll,
    async prepare(directory) {
      const found = chatWorkspaceForDirectory(directory, opts.homeDir);
      if (!found) return null;
      const outcome = await sync(found.slug);
      await linkChatDirectory(found.chatDir, mirrorDir(opts.homeDir, found.slug));
      return { slug: found.slug, outcome };
    },
    start() {
      if (watcher || interval) return;
      stopped = false;
      const root = mirrorsRoot(opts.homeDir);
      try {
        fs.mkdirSync(root, { recursive: true });
        watcher = fs.watch(root, { recursive: true, persistent: false }, (_event, filename) => {
          if (!filename) return;
          const parts = String(filename).split(/[\\/]/);
          const name = parts.at(-1) ?? '';
          // The manifest and temp files are written by the sync itself.
          if (parts.length < 2 || name === SYNC_MANIFEST_NAME || name.endsWith('.tmp')) return;
          schedule(parts[0]!);
        });
        watcher.on('error', (error) => opts.log?.('[chat-workspaces] watcher stopped', error));
      } catch (error) {
        opts.log?.('[chat-workspaces] could not watch mirrors; relying on the periodic sync', error);
      }
      interval = setInterval(() => void syncAll(), opts.intervalMs ?? 10 * 60_000);
      interval.unref?.();
    },
    stop() {
      stopped = true;
      watcher?.close();
      watcher = null;
      if (interval) clearInterval(interval);
      interval = null;
      for (const t of timers.values()) clearTimeout(t);
      timers.clear();
    },
  };
}
