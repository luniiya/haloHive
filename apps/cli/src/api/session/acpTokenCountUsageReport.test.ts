import { expect, it } from 'vitest';
import { buildUsageReportFromAcpTokenCount as build } from './acpTokenCountUsageReport';

it('persists one inference per Codex cumulative position', () => {
  const params = { provider: 'codex' as const, sessionId: 's', turnId: 't' };
  const body = { key: 'codex-app-server:a', model: 'gpt-5', tokens: { total: 45 }, lastUsage: { total: 12, input: 10, output: 2 } };
  expect(build({ ...params, body })).toMatchObject({
    agent: 'codex', model: 'gpt-5', key: 'codex-app-server:a:at:45', tokens: body.lastUsage, turnId: 't',
  });
});

it('upserts prompt measurements per turn, ignoring context-only updates', () => {
  const params = { provider: 'gemini' as const, sessionId: 's', turnId: 't' };
  expect(build({ ...params, body: { tokens: { used: 12, size: 20 } } })).toBeNull();
  const body = { key: 'acp-prompt-usage', modelId: 'gemini-4-neon', tokens: { input: 3, output: 2 } };
  expect(build({ ...params, body })).toMatchObject({ key: 'gemini:usage:t', model: body.modelId, tokens: { total: 5 } });
});

it('uses the last MCP inference instead of the thread total', () => {
  const info = { total_token_usage: { total_tokens: 80 }, last_token_usage: {
    input_tokens: 10, cached_input_tokens: 8, output_tokens: 3, reasoning_output_tokens: 1,
  } };
  expect(build({ provider: 'codex', sessionId: 's', body: { info } })).toMatchObject({
    key: 'codex-mcp:80', tokens: { input: 10, cache_read: 8, output: 3, thought: 1, total: 13 },
  });
});
