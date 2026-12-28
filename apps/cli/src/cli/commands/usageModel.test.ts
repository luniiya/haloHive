import { expect, it } from 'vitest';
import { openCodeRow, transcriptDecoder } from './usageModel';

const timestamp = '2024-01-01T04:05:06Z';

it('reads Claude assistant counters with a stable ID and skips malformed records', () => {
  const decode = transcriptDecoder('claude', '');
  const message = { id: 'm', model: 'example', usage: {
    input_tokens: 2, output_tokens: 3, cache_read_input_tokens: 4, cache_creation_input_tokens: 5,
  } };
  expect(decode(JSON.stringify({ type: 'assistant', timestamp, message, uuid: 'other' }))).toEqual({
    key: 'import:claude:m', agent: 'claude', model: 'example', timestamp: Date.parse(timestamp),
    tokens: { input: 2, output: 3, cacheRead: 4, cacheWrite: 5, total: 14 },
  });
  for (const line of ['{', 'null', JSON.stringify({ type: 'user', message, timestamp }),
    JSON.stringify({ type: 'assistant', message, timestamp: 'invalid' })]) expect(decode(line)).toBeUndefined();
});

function codex() {
  const decode = transcriptDecoder('codex', '');
  decode(JSON.stringify({ type: 'session_meta', payload: { session_id: 's' } }));
  decode(JSON.stringify({ type: 'turn_context', payload: { model: 'gpt-5' } }));
  const usage = (n: number) => ({
    input_tokens: n * 8, cached_input_tokens: n * 5, output_tokens: n * 2,
    reasoning_output_tokens: n, total_tokens: n * 10,
  });
  return (total?: number, last?: number) => decode(JSON.stringify({ type: 'event_msg', timestamp,
    payload: { type: 'token_count', info: {
      total_token_usage: total && usage(total), last_token_usage: last && usage(last),
    } },
  }));
}

it('skips repeated Codex snapshots, subtracts cumulative counters and excludes inherited history', () => {
  const event = codex();
  expect(event(100, 1)).toMatchObject({ model: 'gpt-5', key: 'import:codex:s:at:1000',
    tokens: { input: 3, output: 2, cacheRead: 5, total: 10 } });
  expect(event(100, 1)).toBeUndefined();
  expect(event(102)?.tokens.total).toBe(20);
  expect(event(101)).toBeUndefined();
  expect(event(1, 1)?.tokens.total).toBe(10);
  expect(event(2)?.tokens.total).toBe(10);
});

it('tracks last-only measurements when cumulative reports resume', () => {
  const event = codex();
  expect(event(undefined, 2)?.tokens.total).toBe(20);
  expect(event(3)?.tokens.total).toBe(10);
});

it('uses explicit Antigravity step counters only', () => {
  const decode = transcriptDecoder('agy', 'conversation');
  const step = { created_at: timestamp, step_index: 0, model: 'example' };
  expect(decode(JSON.stringify(step))).toBeUndefined();
  expect(decode(JSON.stringify({ ...step, input_tokens: 2, output_tokens: 3, cache_read_tokens: 7 })))
    .toMatchObject({ key: 'import:agy:conversation:0', tokens: { total: 12, input: 2, cacheRead: 7 } });
});

it('counts OpenCode reasoning once for inclusive and exclusive outputs', () => {
  for (const output of [3, 5]) {
    const data = JSON.stringify({ role: 'assistant', modelID: 'example', tokens: {
      input: 1, output, reasoning: 2, cache: { read: 10, write: 4 }, total: 20,
    } });
    expect(openCodeRow({ id: 'm', session_id: 's', time_created: 1000, data })).toMatchObject({
      key: 'import:opencode:s:m', tokens: { total: 20, output: 5, cacheWrite: 4 },
    });
  }
  expect(openCodeRow({ data: '{' })).toBeUndefined();
});
