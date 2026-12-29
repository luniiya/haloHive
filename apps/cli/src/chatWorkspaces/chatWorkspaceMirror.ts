import fs from 'node:fs/promises';
import path from 'node:path';

import {
  chatWorkspaceContentHash,
  chatWorkspaceContentProblem,
  chatWorkspacePathProblem,
} from '@halohive/protocol';

import { SYNC_MANIFEST_NAME, type FileState } from './chatWorkspaceModel';

/**
 * The local copy of a workspace. Only regular files with allowed paths are read; symlinks are never followed and
 * never written through, so a synced path can not escape the mirror folder.
 */

const fatalUtf8 = new TextDecoder('utf-8', { fatal: true });

async function lstatOrNull(p: string) {
  try {
    return await fs.lstat(p);
  } catch {
    return null;
  }
}

export async function readMirror(dir: string): Promise<Map<string, FileState>> {
  const out = new Map<string, FileState>();
  const readFile = async (rel: string) => {
    if (chatWorkspacePathProblem(rel)) return;
    const abs = path.join(dir, ...rel.split('/'));
    const st = await lstatOrNull(abs);
    if (!st?.isFile()) return;
    let content: string;
    try {
      content = fatalUtf8.decode(await fs.readFile(abs));
    } catch {
      return;
    }
    if (chatWorkspaceContentProblem(content)) return;
    out.set(rel, { content, hash: chatWorkspaceContentHash(content) });
  };
  const walk = async (rel: string) => {
    const abs = path.join(dir, ...rel.split('/'));
    const st = await lstatOrNull(abs);
    if (!st?.isDirectory()) return;
    for (const entry of await fs.readdir(abs, { withFileTypes: true })) {
      const child = `${rel}/${entry.name}`;
      if (entry.isDirectory()) await walk(child);
      else if (entry.isFile()) await readFile(child);
    }
  };
  await readFile('AGENTS.md');
  await readFile('CLAUDE.md');
  await walk('memory');
  return out;
}

/** Writes (or deletes, for null) one file, refusing unsafe paths and symlinked folders on the way. */
export async function writeMirrorFile(dir: string, rel: string, content: string | null): Promise<void> {
  const problem = chatWorkspacePathProblem(rel);
  if (problem) throw new Error(`Refusing chat workspace path ${JSON.stringify(rel)}: ${problem}`);
  const parts = rel.split('/');
  let cur = dir;
  for (const part of parts.slice(0, -1)) {
    cur = path.join(cur, part);
    const st = await lstatOrNull(cur);
    if (st?.isSymbolicLink() || (st && !st.isDirectory())) throw new Error(`Refusing to write through ${cur}`);
    if (!st) {
      if (content === null) return;
      await fs.mkdir(cur);
    }
  }
  const target = path.join(cur, parts.at(-1)!);
  const st = await lstatOrNull(target);
  if (st && !st.isFile()) throw new Error(`Refusing to replace ${target}`);
  if (content === null) {
    if (st) await fs.unlink(target);
    return;
  }
  const tmp = `${target}.${process.pid}.${Date.now()}.tmp`;
  await fs.writeFile(tmp, content, 'utf8');
  await fs.rename(tmp, target);
}

export type SyncManifest = { base: Record<string, string>; revision: string | null };

export async function readManifest(dir: string): Promise<SyncManifest> {
  try {
    const raw = JSON.parse(await fs.readFile(path.join(dir, SYNC_MANIFEST_NAME), 'utf8')) as Partial<SyncManifest>;
    const base: Record<string, string> = {};
    for (const [k, v] of Object.entries(raw.base ?? {})) if (typeof v === 'string') base[k] = v;
    return { base, revision: typeof raw.revision === 'string' ? raw.revision : null };
  } catch {
    return { base: {}, revision: null };
  }
}

export async function writeManifest(dir: string, manifest: SyncManifest): Promise<void> {
  const file = path.join(dir, SYNC_MANIFEST_NAME);
  const next = `${JSON.stringify(manifest, null, 2)}\n`;
  const prev = await fs.readFile(file, 'utf8').catch(() => null);
  if (prev === next) return;
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(file, next, 'utf8');
}

/**
 * Points a chat folder at its workspace: `AGENTS.md` and `CLAUDE.md` link to the mirror's files and `memory/` links to
 * the mirror's memory folder, so every chat of the workspace reads and writes the same notes. Real files or folders
 * already in the chat are left alone. Where links are not allowed (Windows without rights) the files are copied
 * and the folder becomes a junction.
 */
export async function linkChatDirectory(chatDir: string, mirror: string): Promise<void> {
  await fs.mkdir(path.join(mirror, 'memory'), { recursive: true });
  const link = async (name: string, kind: 'file' | 'dir') => {
    const target = path.join(mirror, name);
    const at = path.join(chatDir, name);
    const st = await lstatOrNull(at);
    if (st?.isSymbolicLink()) {
      if (path.resolve(chatDir, await fs.readlink(at)) === target) return;
      await fs.unlink(at);
    } else if (st) {
      return;
    }
    if (kind === 'file' && !(await lstatOrNull(target))?.isFile()) return;
    try {
      await fs.symlink(target, at, kind === 'dir' ? (process.platform === 'win32' ? 'junction' : 'dir') : 'file');
    } catch (error) {
      if (kind === 'dir') throw error;
      await fs.copyFile(target, at);
    }
  };
  await link('AGENTS.md', 'file');
  await link('CLAUDE.md', 'file');
  await link('memory', 'dir');
}
