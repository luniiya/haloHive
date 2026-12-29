import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { batchWrites, chatWorkspaceForDirectory, mergeAppendOnly, planSync, type FileState } from './chatWorkspaceModel';

const home = path.resolve('/home/user');
const chats = path.join(home, '.config', 'lmchattydata');

describe('chatWorkspaceForDirectory', () => {
  it('maps chat folders to their workspace', () => {
    expect(chatWorkspaceForDirectory(path.join(chats, 'chat-20261229-1432-k3f9'), home)).toEqual({
      slug: 'default',
      chatDir: path.join(chats, 'chat-20261229-1432-k3f9'),
    });
    expect(chatWorkspaceForDirectory(path.join(chats, 'school', 'chat-1'), home)?.slug).toBe('school');
  });

  it('ignores everything else', () => {
    for (const dir of [
      chats,
      path.join(chats, '_workspaces'),
      path.join(chats, '_workspaces', 'default'),
      path.join(chats, 'School', 'chat-1'),
      path.join(chats, 'a', 'b', 'c'),
      path.join(home, 'code', 'project'),
      path.join(chats, '..', 'other'),
    ]) {
      expect(chatWorkspaceForDirectory(dir, home)).toBeNull();
    }
  });
});

describe('mergeAppendOnly', () => {
  it('keeps the side that only appended', () => {
    expect(mergeAppendOnly('a\n', 'a\nb\n')).toBe('a\nb\n');
    expect(mergeAppendOnly('a\nb\n', 'a\n')).toBe('a\nb\n');
  });

  it('keeps every line of two diverged copies, server first', () => {
    expect(mergeAppendOnly('# idx\n- one\n', '# idx\n- two\n')).toBe('# idx\n- one\n- two\n');
    expect(mergeAppendOnly('x', 'y')).toBe('x\ny\n');
  });
});

const f = (content: string): FileState => ({ content, hash: `h:${content}` });
const map = (o: Record<string, string>) => new Map(Object.entries(o).map(([k, v]) => [k, f(v)]));

describe('planSync', () => {
  it('pulls server changes and pushes local ones against the server hash', () => {
    const base = { 'AGENTS.md': 'h:a', 'memory/x.md': 'h:x', 'memory/gone.md': 'h:g' };
    const plan = planSync(
      map({ 'AGENTS.md': 'a', 'memory/x.md': 'x2', 'memory/gone.md': 'g', 'memory/new.md': 'n' }),
      map({ 'AGENTS.md': 'a2', 'memory/x.md': 'x' }),
      base,
    );
    expect(plan.local).toEqual([
      { path: 'AGENTS.md', content: 'a2' },
      { path: 'memory/gone.md', content: null },
    ]);
    expect(plan.push).toEqual([
      { path: 'memory/new.md', content: 'n', baseHash: null },
      { path: 'memory/x.md', content: 'x2', baseHash: 'h:x' },
    ]);
  });

  it('merges files changed on both sides and never lets a delete beat an edit', () => {
    const plan = planSync(
      map({ 'memory/INDEX.md': '# i\n- mine\n', 'memory/kept.md': 'edited here' }),
      map({ 'memory/INDEX.md': '# i\n- theirs\n', 'memory/b.md': 'edited there' }),
      { 'memory/INDEX.md': 'h:# i\n', 'memory/kept.md': 'h:old', 'memory/b.md': 'h:old' },
    );
    expect(plan.local).toEqual([
      { path: 'memory/INDEX.md', content: '# i\n- theirs\n- mine\n' },
      { path: 'memory/b.md', content: 'edited there' },
    ]);
    expect(plan.push).toEqual([
      { path: 'memory/INDEX.md', content: '# i\n- theirs\n- mine\n', baseHash: 'h:# i\n- theirs\n' },
      { path: 'memory/kept.md', content: 'edited here', baseHash: null },
    ]);
  });

  it('does nothing when both sides agree', () => {
    expect(planSync(map({ a: '1' }), map({ a: '1' }), {})).toEqual({ local: [], push: [] });
  });
});

it('batches writes by size and count', () => {
  const w = (n: number) => ({ content: 'x'.repeat(n) });
  expect(batchWrites([w(3), w(3), w(3)], 6, 10).map((b) => b.length)).toEqual([2, 1]);
  expect(batchWrites([w(10)], 6, 10).map((b) => b.length)).toEqual([1]);
  expect(batchWrites([w(0), w(0), w(0)], 6, 2).map((b) => b.length)).toEqual([2, 1]);
});
