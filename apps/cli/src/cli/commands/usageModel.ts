export const sources = ['claude', 'codex', 'opencode', 'agy'] as const;
export type Source = typeof sources[number];
export type HistoryRow = {
  key: string;
  timestamp: number;
  agent: Source;
  model: string;
  tokens: { input: number; output: number; cacheRead: number; cacheWrite: number; total: number };
};

function count(value: unknown): number {
  if (value == null) return 0;
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : NaN;
}

function row(agent: Source, id: unknown, time: unknown, model: unknown,
  input: number, output: number, cacheRead: number, cacheWrite: number): HistoryRow | undefined {
  const total = input + output + cacheRead + cacheWrite;
  const timestamp = typeof time === 'string' ? Date.parse(time) : count(time);
  if (!time || !Number.isFinite(new Date(timestamp).getTime()) || timestamp < 0 ||
    typeof id !== 'string' || !id || /\s/.test(id) || id.length > 220 ||
    !Number.isSafeInteger(total) || total <= 0 || input < 0 || output < 0 || cacheRead < 0 || cacheWrite < 0) return;
  return {
    key: `import:${agent}:${id}`, timestamp, agent,
    model: typeof model === 'string' && model.trim() && model.length <= 256 ? model.trim() : 'unknown',
    tokens: { input, output, cacheRead, cacheWrite, total },
  };
}

function parse(line: unknown) {
  if (typeof line !== 'string') return;
  try { return JSON.parse(line); } catch { return; }
}

export function openCodeRow(record: Record<string, unknown>) {
  const data = parse(record.data);
  const t = data?.tokens;
  if (data?.role !== 'assistant' || !t) return;
  const input = count(t.input);
  const read = count(t.cache?.read);
  const write = count(t.cache?.write);
  const output = count(t.output);
  // Some providers already include reasoning in output.
  const reasoning = t.total === input + read + write + output ? 0 : count(t.reasoning);
  if (typeof record.id !== 'string') return;
  const id = record.session_id ? `${record.session_id}:${record.id}` : record.id;
  return row('opencode', id, record.time_created, data.modelID, input, output + reasoning, read, write);
}

function counters(t: any) {
  return [count(t.input_tokens), count(t.output_tokens), count(t.cached_input_tokens), count(t.cache_write_input_tokens)];
}

// One decoder per file. A Codex turn can contain many separate inferences.
export function transcriptDecoder(source: Exclude<Source, 'opencode'>, conversation: string) {
  let session: string | undefined;
  let model: unknown;
  let previous = [0, 0, 0, 0];
  let watermark = 0;
  let epoch = '';
  return (line: string): HistoryRow | undefined => {
    const event = parse(line);
    if (!event) return;
    if (source === 'claude') {
      const m = event.message;
      const t = m?.usage;
      if (event.type !== 'assistant' || !t) return;
      return row(source, m.id || event.uuid, event.timestamp, m.model, count(t.input_tokens),
        count(t.output_tokens), count(t.cache_read_input_tokens), count(t.cache_creation_input_tokens));
    }
    if (source === 'agy') {
      if (!Number.isSafeInteger(event.step_index)) return;
      return row(source, `${conversation}:${event.step_index}`, event.created_at, event.model,
        count(event.input_tokens), count(event.output_tokens), count(event.cache_read_tokens), count(event.cache_write_tokens));
    }
    const p = event.payload;
    if (event.type === 'session_meta') {
      const id = p?.id ?? p?.session_id;
      if (typeof id === 'string') session = id;
    }
    if (event.type === 'turn_context') model = p?.model;
    if (!session || event.type !== 'event_msg' || p?.type !== 'token_count' || !p.info) return;
    const { total_token_usage: total, last_token_usage: last } = p.info;
    if (!total && !last) return;
    const current = total && counters(total);
    const delta = last ? counters(last) : current.map((n: number, i: number) => n - previous[i]);
    const [prompt, output, read, write] = delta;
    const next = total ? count(total.total_tokens ?? current[0] + current[1]) : watermark + prompt + output;
    if (!Number.isSafeInteger(next) || next <= 0 || next === watermark) return;
    if (next < watermark) {
      // A fresh counter starts at the last inference. Ignore stale out-of-order snapshots.
      if (!last || next !== prompt + output) return;
      epoch = `:reset:${Date.parse(event.timestamp)}`;
    }
    // Do not attribute an inherited cumulative prefix to the first observed inference.
    previous = current ?? previous.map((n, i) => n + delta[i]);
    watermark = next;
    return row(source, `${session}:at:${next}${epoch}`, event.timestamp, p.model ?? model,
      prompt - read - write, output, read, write);
  };
}
