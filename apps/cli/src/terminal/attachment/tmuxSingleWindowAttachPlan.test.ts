import { expect, it } from 'vitest';

import { createTmuxSingleWindowAttachPlan } from './tmuxSingleWindowAttachPlan';

it('lets tmux drop the temporary session when its client goes away', () => {
  const plan = createTmuxSingleWindowAttachPlan({ sessionId: 's/1', target: '=main:agent', processId: 7, nowMs: 9 });
  expect(plan.tempSessionName).toBe('happy-attach-s-1-7-9');
  // set only once attached: a detached session with this option would be destroyed before the attach
  expect(plan.createSessionArgs).not.toContain('destroy-unattached');
  expect(plan.attachSessionArgs).toEqual([
    'attach-session', '-t', plan.tempSessionName, ';',
    'set-option', '-t', plan.tempSessionName, 'destroy-unattached', 'on',
  ]);
});
