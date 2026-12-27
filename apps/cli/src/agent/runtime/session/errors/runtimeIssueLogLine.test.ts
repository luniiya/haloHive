import { describe, expect, it } from 'vitest';

import { runtimeIssueLogLine } from './runtimeIssueLogLine';

describe('runtimeIssueLogLine', () => {
  it('names the provider, the reason and the provider message', () => {
    const issue = { v: 1, scope: 'primary_session', status: 'failed', code: 'auth_error', source: 'auth_error', occurredAt: 1,
      provider: 'agy', providerTurnId: 't1', sanitizedPreview: 'Authentication required' } as const;
    expect(runtimeIssueLogLine(issue as never)).toBe(
      '[runtime-issue] turn failed: provider=agy code=auth_error source=auth_error turn=t1 message="Authentication required"');
  });
});
