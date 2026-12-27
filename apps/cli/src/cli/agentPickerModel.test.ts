import { describe, expect, it } from 'vitest';

import { movePicker, parseAgentUsage, pickerKey, rankAgents, withAgentUse } from './agentPickerModel';

describe('rankAgents', () => {
  const available = ['claude', 'codex', 'agy', 'gemini'];

  it('puts the most used first and keeps catalog order for ties', () => {
    expect(rankAgents({ available, usage: { codex: 9, agy: 4 } })).toEqual(['codex', 'agy', 'claude', 'gemini']);
    expect(rankAgents({ available, usage: {} })).toEqual(available);
  });

  it('only lists available agents, even if others were used', () => {
    expect(rankAgents({ available: ['claude'], usage: { codex: 50 } })).toEqual(['claude']);
  });

  it('uses a configured order first, then the rest by usage', () => {
    expect(rankAgents({ available, usage: { codex: 9 }, order: ['gemini', 'nope', 'gemini'] })).toEqual(['gemini', 'codex', 'claude', 'agy']);
  });
});

describe('usage file', () => {
  it('parses counts and ignores junk', () => {
    expect(parseAgentUsage('{"counts":{"codex":3,"bad":"x","neg":-1}}')).toEqual({ codex: 3 });
    expect(parseAgentUsage('nope')).toEqual({});
    expect(parseAgentUsage(null)).toEqual({});
  });

  it('counts a pick', () => {
    expect(withAgentUse(withAgentUse({}, 'claude'), 'claude')).toEqual({ claude: 2 });
  });
});

describe('picker keys', () => {
  it('moves with arrows and j/k, wrapping around', () => {
    expect(movePicker(0, pickerKey('\u001b[A'), 3)).toBe(2);
    expect(movePicker(2, pickerKey('j'), 3)).toBe(0);
    expect(pickerKey('\r')).toBe('enter');
    expect(pickerKey('\u0003')).toBe('cancel');
  });
});
