import { expect, it } from 'vitest';
import { parseLegacyMeta, resumeArgs } from './localChatModel';

it('handles CRLF, missing dates and unknown engines without executing metadata', () => {
  expect(parseLegacyMeta('title=A=B\r\nengine=other\r\ncreated=bad\r\nstarted=false'))
    .toMatchObject({ title: 'A=B', agent: undefined, created: undefined, started: false });
});

it('selects the native resume command', () => {
  expect(resumeArgs('gemini')).toEqual(['--resume', 'latest']);
  expect(resumeArgs('codex')).toEqual(['resume', '--last']);
  for (const agent of ['agy', 'opencode', 'kimi', 'claude'] as const) {
    expect(resumeArgs(agent)).toEqual(['--continue']);
  }
});

it('keeps custom icons intact and omits the default white square', () => {
  expect(parseLegacyMeta('icon= 🖨️ \r\n').chatIcon).toBe('🖨️');
  for (const raw of ['', 'icon=', 'icon=  ', 'icon=⬜']) {
    expect(parseLegacyMeta(raw).chatIcon).toBeUndefined();
  }
});
