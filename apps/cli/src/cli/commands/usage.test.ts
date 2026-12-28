import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { expect, it, vi } from 'vitest';
import { collect, usageCommand } from './usage';

it('deduplicates across files, keeps completed Claude usage and tolerates trailing fragments', async () => {
  const home = mkdtempSync(join(tmpdir(), 'history-'));
  try {
    const dir = join(home, '.claude/projects/example');
    mkdirSync(dir, { recursive: true });
    for (const n of [1, 2]) {
      const line = JSON.stringify({ type: 'assistant', timestamp: 1000,
        message: { id: 'm', usage: { output_tokens: n } } });
      writeFileSync(join(dir, n + '.jsonl'), line + '\n{');
    }
    const result = await collect('claude', home);
    expect(result.files).toBe(2);
    expect(result.rows.map(row => row.tokens.total)).toEqual([2]);
  } finally { rmSync(home, { recursive: true }); }
});

it('reads OpenCode message JSON from SQLite and skips broken rows', async () => {
  const home = mkdtempSync(join(tmpdir(), 'history-'));
  try {
    const dir = join(home, '.local/share/opencode');
    mkdirSync(dir, { recursive: true });
    const db = new DatabaseSync(join(dir, 'opencode.db'));
    db.exec("CREATE TABLE message(id, session_id, time_created, data); INSERT INTO message VALUES ('a','s',123,'{')");
    db.prepare("INSERT INTO message VALUES ('b','s',123,?)").run(JSON.stringify({
      role: 'assistant', tokens: { output: 1 },
    }));
    db.close();
    expect((await collect('opencode', home)).rows.map(row => row.key)).toEqual(['import:opencode:s:b']);
  } finally { rmSync(home, { recursive: true }); }
});

const mocks = vi.hoisted(() => ({ home: '', read: vi.fn(), post: vi.fn() }));
vi.mock('node:os', async importOriginal => ({
  ...await importOriginal<typeof import('node:os')>(), homedir: () => mocks.home,
}));
vi.mock('@/persistence', () => ({ readCredentials: mocks.read }));
vi.mock('@/api/client/serverHttpBaseUrl', () => ({ resolveServerHttpBaseUrl: () => 'https://hive.example.com' }));
vi.mock('axios', () => ({ default: { post: mocks.post } }));

it('keeps dry runs offline and sends selected sources in bounded batches', async () => {
  mocks.home = mkdtempSync(join(tmpdir(), 'history-'));
  const log = vi.spyOn(console, 'log').mockImplementation(() => {});
  try {
    const dir = join(mocks.home, '.claude/projects');
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'example.jsonl'), Array.from({ length: 501 }, (_, i) =>
      JSON.stringify({ type: 'assistant', timestamp: 1000, message: {
        id: String(i), model: 'claude-sonnet-4-6', usage: { input_tokens: 1 },
      } })).join('\n'));
    const args = ['import', '--source', 'claude'];
    await usageCommand([...args, '--dry-run']);
    expect(mocks.read).not.toHaveBeenCalled();
    expect(mocks.post).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalledWith('claude | 1 | 501 | 501 | $0.00');
    mocks.read.mockResolvedValue({});
    mocks.post.mockImplementation(async (_, body) => ({ data: { imported: body.rows.length } }));
    await usageCommand(args);
    expect(mocks.post.mock.calls.map(call => call[1].rows.length)).toEqual([500, 1]);
  } finally {
    log.mockRestore();
    rmSync(mocks.home, { recursive: true });
  }
});
