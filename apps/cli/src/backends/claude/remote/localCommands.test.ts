import { describe, expect, it } from 'vitest';

import { completeClaudeRemoteClear } from './localCommands';

describe('completeClaudeRemoteClear', () => {
    it('closes the local turn before signalling ready', async () => {
        const calls: string[] = [];
        await completeClaudeRemoteClear(
            {
                onCompletionEvent: (event) => calls.push(`event:${event}`),
                onSessionReset: () => calls.push('reset'),
                onLocalTurnCompleted: async () => {
                    calls.push('turnCompleted');
                },
                onReady: () => {
                    calls.push('ready');
                },
            },
            () => calls.push('accepted'),
        );
        expect(calls).toEqual(['event:Context was reset', 'reset', 'accepted', 'turnCompleted', 'ready']);
    });

    it('still signals ready when no turn closer is wired', async () => {
        const calls: string[] = [];
        await completeClaudeRemoteClear({ onReady: () => { calls.push('ready'); } }, () => calls.push('accepted'));
        expect(calls).toEqual(['accepted', 'ready']);
    });
});
