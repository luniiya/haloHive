import { describe, expect, it } from 'vitest';

import { extractClaudeTerminalInitialPrompt } from './terminalInitialPrompt';

describe('extractClaudeTerminalInitialPrompt', () => {
  it('keeps every value of a variadic flag instead of reading the second as the prompt', () => {
    const result = extractClaudeTerminalInitialPrompt(['--allowedTools', 'Grep', 'Glob', '--model', 'sonnet']);
    expect(result.prompt).toBeNull();
    expect(result.claudeArgs).toEqual(['--allowedTools', 'Grep', 'Glob', '--model', 'sonnet']);
  });

  it('still reads a positional prompt after a single-value flag', () => {
    const result = extractClaudeTerminalInitialPrompt(['--model', 'sonnet', 'hello']);
    expect(result.prompt).toBe('hello');
    expect(result.claudeArgs).toEqual(['--model', 'sonnet']);
  });

  it('reads the prompt after -- even when a variadic flag precedes it', () => {
    const result = extractClaudeTerminalInitialPrompt(['--allowedTools', 'Grep', '--', 'hello']);
    expect(result.prompt).toBe('hello');
    expect(result.claudeArgs).toEqual(['--allowedTools', 'Grep']);
  });
});
