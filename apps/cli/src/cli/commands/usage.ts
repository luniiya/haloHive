import { createReadStream, globSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { createInterface } from 'node:readline';
import { parseArgs } from 'node:util';
import { priceHistory } from '@halohive/protocol';
import { openCodeRow, sources, transcriptDecoder, type HistoryRow, type Source } from './usageModel';

const patterns = {
  claude: ['.claude/projects/**/*.jsonl'],
  codex: ['.codex/sessions/**/*.jsonl', '.codex/archived_sessions/**/*.jsonl'],
  opencode: ['.local/share/opencode/opencode*.db'],
  agy: ['.gemini/antigravity-cli/brain/*/.system_generated/logs/transcript.jsonl'],
};

export async function collect(source: Source, home: string) {
  const files = globSync(patterns[source], { cwd: home });
  const rows = new Map<string, HistoryRow>();
  function add(row?: HistoryRow) {
    if (!row) return;
    // Claude may emit several progressively updated blocks for one message.
    const old = rows.get(row.key);
    if (!old || old.tokens.total < row.tokens.total) rows.set(row.key, row);
  }
  let failed = 0;
  for (const file of files) {
    const path = join(home, file);
    try {
      if (source === 'opencode') {
        const { DatabaseSync } = await import('node:sqlite');
        const db = new DatabaseSync(path, { readOnly: true });
        try {
          for (const record of db.prepare('SELECT id, session_id, time_created, data FROM message').iterate()) {
            add(openCodeRow(record));
          }
        } finally { db.close(); }
      } else {
        const decode = transcriptDecoder(source, basename(dirname(dirname(dirname(path)))));
        const lines = createInterface({ input: createReadStream(path), crlfDelay: Infinity });
        for await (const line of lines) add(decode(line));
      }
    } catch { failed++; }
  }
  return { files: files.length, rows: [...rows.values()], failed };
}

async function uploader() {
  const { readCredentials } = await import('@/persistence');
  const credentials = await readCredentials();
  if (!credentials) throw new Error('Sign in with hh auth login before importing.');
  const { resolveServerHttpBaseUrl } = await import('@/api/client/serverHttpBaseUrl');
  const { default: axios } = await import('axios');
  return async (rows: HistoryRow[]) => {
    try {
      const { data } = await axios.post(`${resolveServerHttpBaseUrl()}/v1/usage/import`, { rows }, {
        headers: { Authorization: `Bearer ${credentials.token}` }, timeout: 60000,
      });
      if (!Number.isInteger(data.imported)) throw new Error();
      return data.imported as number;
    } catch {
      throw new Error('Usage upload failed. Check sign-in and server version, then rerun safely.');
    }
  };
}

export async function usageCommand(args: string[]) {
  const help = 'hh usage import [--dry-run] [--source claude,codex,opencode,agy]';
  if (args.includes('--help') || args.includes('-h')) return console.log(help);
  if (args[0] !== 'import') throw new Error(help);
  const { values } = parseArgs({ args: args.slice(1), options: {
    'dry-run': { type: 'boolean' }, source: { type: 'string' },
  } });
  const selected = new Set(values.source?.split(',') ?? sources);
  if ([...selected].some(name => !sources.some(s => s === name))) throw new Error(help);
  const send = values['dry-run'] ? null : await uploader();
  let imported = 0;
  let unpriced = 0;
  let turns = 0;
  let totalFiles = 0;
  let totalTokens = 0;
  let totalUsd = 0;
  console.log('Source | Files | Turns | Tokens | Est. API Value');
  for (const source of sources) {
    if (!selected.has(source)) continue;
    const { files, rows, failed } = await collect(source, homedir());
    if (failed) console.warn(`${source} skipped ${failed} unreadable file(s)`);
    let tokens = 0;
    let usd = 0;
    for (const row of rows) {
      tokens += row.tokens.total;
      const price = priceHistory(row.model, source, row.tokens, new Date(row.timestamp));
      usd += price.apiEquivalentUsd;
      if (price.unpriced) unpriced += row.tokens.total;
    }
    turns += rows.length;
    totalFiles += files;
    totalTokens += tokens;
    totalUsd += usd;
    console.log([source, files, rows.length, tokens, '$' + usd.toFixed(2)].join(' | '));
    if (send) {
      for (let i = 0; i < rows.length; i += 500) imported += await send(rows.slice(i, i + 500));
    }
  }
  console.log(['Total', totalFiles, turns, totalTokens, '$' + totalUsd.toFixed(2)].join(' | '));
  if (unpriced) console.warn(`${unpriced} tokens have no known price.`);
  console.log(send ? `Imported ${imported}, skipped ${turns - imported} duplicates.` : 'Dry run. Nothing uploaded.');
}
