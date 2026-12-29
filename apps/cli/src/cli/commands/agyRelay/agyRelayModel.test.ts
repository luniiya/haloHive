import { describe, expect, it, vi } from 'vitest';
import { consumeDuplicate, extractUserRequest, injectWebMessage, parseState, parseStep, plannerCalls, relayUsage, startDuplexVoice, textHash, tmuxCommands } from './agyRelayModel';
describe('agy relay model', () => {
  it('parses valid transcript steps and rejects malformed lines', () => {
    expect(parseStep('{"step_index":1,"source":"MODEL","type":"PLANNER_RESPONSE"}')?.step_index).toBe(1);
    expect(parseStep('{')).toBeNull(); expect(parseStep('{"step_index":-1}')).toBeNull();
  });
  it('extracts requests and preserves multiline content', () => {
    expect(extractUserRequest('<USER_REQUEST>\nhello\nworld\n</USER_REQUEST>')).toBe('hello\nworld');
    expect(extractUserRequest(' hello ')).toBe('hello');
    expect(extractUserRequest('<USER_REQUEST>one</USER_REQUEST><USER_REQUEST>two</USER_REQUEST>')).toBe('one\n\ntwo');
  });
  it('consumes only one matching recent injection', () => {
    const entries = [{hash:textHash('hello\r\nworld'),time:100}];
    expect(consumeDuplicate(entries, ' hello\nworld ', 101)).toBe(true);
    expect(consumeDuplicate(entries, 'hello\nworld', 102)).toBe(false);
    entries.push({hash:textHash('x'),time:0}); expect(consumeDuplicate(entries, 'x', 120001)).toBe(false);
  });
  it('decodes argument values once and keeps original indexes across malformed calls', () => {
    const step = { step_index: 1, source: 'MODEL', type: 'PLANNER_RESPONSE', tool_calls: [
      { name: '' }, { name: 'run', args: { text: '"123"', flag: 'true', raw: 'hello', list: '[1]' } },
    ] };
    expect(plannerCalls(step, 'step')).toEqual([{
      type: 'tool-call', id: 'step-tool-1', callId: 'step-tool-1', name: 'run',
      input: { text: '123', flag: true, raw: 'hello', list: [1] },
    }]);
  });
  it('builds argv without shell interpolation', () => {
    expect(tmuxCommands('a;$(x)', 'buf')[1]).toEqual(['paste-buffer','-p','-d','-b','buf','-t','a;$(x)']);
  });
  it('validates persisted state', () => {
    const s = {sessionId:'a',encryptionMode:'plain',lastStepIndex:-1,tmuxTarget:'t',conversationId:'c',path:'/tmp'};
    expect(parseState(s)).toEqual(s); expect(() => parseState({...s,lastStepIndex:1.5})).toThrow();
  });
});

it('enables duplex before starting live voice using separate tmux buffers', async () => {
  const calls: { args: string[]; input?: string }[] = [];
  let buffer = 0;
  await startDuplexVoice('target', () => `buffer-${++buffer}`, async (args, input) => { calls.push({ args, input }); });
  expect(calls.map(call => call.args[0])).toEqual(['load-buffer', 'paste-buffer', 'send-keys', 'load-buffer', 'paste-buffer', 'send-keys']);
  expect(calls.map(call => call.input).filter(Boolean)).toEqual(['/voice duplex on', '/voice live']);
  expect(calls[0]!.args).toContain('buffer-1');
  expect(calls[3]!.args).toContain('buffer-2');
});

it('forwards only measured relay usage and separates Google cache hits', () => {
  const step = { type: 'PLANNER_RESPONSE', source: 'MODEL', step_index: 1, model: 'gemini-4-neon' };
  expect(relayUsage(step, 'a')).toBeNull();
  const usageMetadata = { promptTokenCount: 20, cachedContentTokenCount: 12, candidatesTokenCount: 2, thoughtsTokenCount: 1 };
  expect(relayUsage({ ...step, usageMetadata }, 'a')).toMatchObject({
    key: 'a', model: step.model, tokens: { input: 8, cache_read: 12, output: 2, thought: 1, total: 23 },
  });
});

it('separates bracketed web paste, Enter and Alt+M without typing message text as keys', async () => {
  vi.useFakeTimers();
  try {
    const tmux = vi.fn(async (_args: string[], _input?: string) => {});
    const sent = injectWebMessage('pane', 'buf', 'one\ntwo', tmux);
    await vi.advanceTimersByTimeAsync(0);
    expect(tmux.mock.calls).toEqual([
      [['load-buffer', '-b', 'buf', '-'], 'one\ntwo'],
      [['paste-buffer', '-p', '-d', '-b', 'buf', '-t', 'pane']],
    ]);
    await vi.advanceTimersByTimeAsync(75);
    expect(tmux).toHaveBeenLastCalledWith(['send-keys', '-t', 'pane', 'Enter']);
    await vi.advanceTimersByTimeAsync(75);
    await sent;
    expect(tmux).toHaveBeenCalledTimes(4);
    expect(tmux).toHaveBeenLastCalledWith(['send-keys', '-t', 'pane', 'M-m']);
  } finally {
    vi.useRealTimers();
  }
});
