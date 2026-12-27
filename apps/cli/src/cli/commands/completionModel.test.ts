import { describe, expect, it } from 'vitest';

import { buildFishCompletion } from './completionModel';

describe('buildFishCompletion', () => {
  it('completes each canonical command once, sorted, without aliases', () => {
    const out = buildFishCompletion(['update', 'claude', 'sessions', 'session', 'claude', 'self-update']);
    const lines = out.split('\n').filter((line) => line.includes('__fish_use_subcommand -a'));
    expect(lines).toEqual([
      'complete -c hh -n __fish_use_subcommand -a claude',
      'complete -c hh -n __fish_use_subcommand -a session',
      'complete -c hh -n __fish_use_subcommand -a update',
    ]);
    expect(out).toContain('-l check');
    expect(out).toContain('-s h -l help');
    expect(out).toContain('-s v -l version');
  });

  it('skips names that are not plain words', () => {
    expect(buildFishCompletion(['ok', 'bad name', '$(x)'])).not.toMatch(/bad|\$\(/);
  });
});
