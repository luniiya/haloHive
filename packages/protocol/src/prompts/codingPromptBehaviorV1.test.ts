import { describe, expect, it } from 'vitest';

import { isCodingPromptResponseOptionsEnabled, resolveCodingPromptBehaviorV1, resolveCodingPromptSessionTitleInstructionModeV1 } from './codingPromptBehaviorV1.js';
import { buildHaloHiveBaseSystemPromptV1 } from './systemPromptBaseV1.js';

describe('coding prompt response options', () => {
  it('is off when the setting was never set', () => {
    expect(resolveCodingPromptBehaviorV1({}).responseOptions).toBe('disabled');
    expect(isCodingPromptResponseOptionsEnabled(undefined)).toBe(false);
  });

  it('is off when the stored value is invalid', () => {
    expect(isCodingPromptResponseOptionsEnabled({ codingPromptBehaviorV1: { responseOptions: 'nope' } })).toBe(false);
  });

  it('is on only when the user opts in', () => {
    expect(isCodingPromptResponseOptionsEnabled({ codingPromptBehaviorV1: { responseOptions: 'agent' } })).toBe(true);
  });

  it('adds the options block to the system prompt only when on', () => {
    expect(buildHaloHiveBaseSystemPromptV1({ settings: {} })).not.toContain('<options>');
    expect(
      buildHaloHiveBaseSystemPromptV1({ settings: { codingPromptBehaviorV1: { responseOptions: 'agent' } } }),
    ).toContain('<options>');
  });
});

describe('session title', () => {
  const titled = (text: string) => ({ summary: { text, updatedAt: 1 } });

  it('a greeting title does not lock the Session: the agent still names it once the task is known', () => {
    for (const text of ['Greeting', 'greetings', 'Hello!', 'User greeting', 'Casual chat', 'New session', 'Test session', 'Small talk']) {
      expect(resolveCodingPromptSessionTitleInstructionModeV1({}, titled(text))).toBe('initial');
    }
  });

  it('a real title locks it in initial mode', () => {
    for (const text of ['Fix duplicate Claude subscription tracking', 'Hello world in Rust', 'Greeting card generator']) {
      expect(resolveCodingPromptSessionTitleInstructionModeV1({}, titled(text))).toBe('disabled');
    }
  });

  it('tells the agent to wait for real content instead of naming a greeting', () => {
    const prompt = buildHaloHiveBaseSystemPromptV1({ settings: {} });
    expect(prompt).toContain('only a greeting or small talk, do not set a title yet');
    expect(prompt).not.toContain('before you respond to the first user message');
  });
});
