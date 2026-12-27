import { describe, expect, it } from 'vitest';
import { consumeDuplicate, extractUserRequest, parseState, parseStep, plannerCalls, startDuplexVoice, textHash, tmuxCommands } from './agyRelayModel';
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
