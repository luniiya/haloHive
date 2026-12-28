
import { it, expect } from 'vitest';
import { openCodeUsageTokens, readOpenCodeUsageTelemetryFromMessageInfo } from './openCodeUsageTelemetry';

it('extracts OpenCode cache and reasoning even without context capacity', () => {
  const info = { role: 'assistant', modelID: 'deepseek-v3', tokens: {
    input: 5, output: 3, reasoning: 1, cache: { read: 8, write: 2 },
  } };
  expect(openCodeUsageTokens(info)).toEqual({ total: 19, input: 5, output: 3, thought: 1, cache_read: 8, cache_creation: 2 });
  expect(readOpenCodeUsageTelemetryFromMessageInfo({ info, fallbackContextWindowTokens: null })).toMatchObject({ model: info.modelID });
});
