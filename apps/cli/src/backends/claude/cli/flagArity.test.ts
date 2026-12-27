import { describe, expect, it } from 'vitest';

import { claudeCliFlagValueCount } from './flagArity';

describe('claudeCliFlagValueCount', () => {
  it('takes every following non-flag token for a variadic flag', () => {
    const args = ['--allowedTools', 'Grep', 'Glob', '--model', 'sonnet'];
    expect(claudeCliFlagValueCount(args, 0)).toBe(2);
  });

  it('takes all paths given to --mcp-config', () => {
    expect(claudeCliFlagValueCount(['--mcp-config', 'a.json', 'b.json'], 0)).toBe(2);
  });

  it('takes exactly one token for a single-value flag', () => {
    expect(claudeCliFlagValueCount(['--model', 'sonnet', 'hello'], 0)).toBe(1);
  });

  it('takes the optional --resume id only when it is not a flag', () => {
    expect(claudeCliFlagValueCount(['--resume', 'abc'], 0)).toBe(1);
    expect(claudeCliFlagValueCount(['--resume', '--yolo'], 0)).toBe(0);
  });

  it('takes nothing for a boolean flag or at the end of args', () => {
    expect(claudeCliFlagValueCount(['--verbose', 'hello'], 0)).toBe(0);
    expect(claudeCliFlagValueCount(['--model'], 0)).toBe(0);
  });
});
