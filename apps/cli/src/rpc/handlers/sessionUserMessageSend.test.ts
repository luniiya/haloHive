import { describe, expect, it } from 'vitest';
import { SESSION_RPC_METHODS } from '@halohive/protocol/rpc';

import { registerSessionUserMessageSendHandler } from './sessionUserMessageSend';

function setup() {
    const handlers = new Map<string, (raw: unknown) => Promise<unknown>>();
    const requests: unknown[] = [];
    registerSessionUserMessageSendHandler(
        { registerHandler: (method: string, fn: (raw: unknown) => Promise<unknown>) => { handlers.set(method, fn); } } as never,
        {
            workingDirectory: '/tmp',
            enqueueSessionUserMessage: async (request) => {
                requests.push(request);
            },
        },
    );
    return { send: (raw: unknown) => handlers.get(SESSION_RPC_METHODS.SESSION_USER_MESSAGE_SEND)!(raw), requests };
}

describe('session.userMessage.send', () => {
    it('forwards the sender\'s requested action so a busy agent can be steered', async () => {
        const { send, requests } = setup();
        await expect(send({ text: 'hi', localId: 'a', requestedAction: { v: 1, kind: 'steer_if_active' } })).resolves.toEqual({ ok: true });
        expect(requests).toEqual([expect.objectContaining({ text: 'hi', localId: 'a', requestedAction: { v: 1, kind: 'steer_if_active' } })]);
    });

    it('leaves the action out when the sender gives none', async () => {
        const { send, requests } = setup();
        await send({ text: 'hi', localId: 'b' });
        expect(requests[0]).not.toHaveProperty('requestedAction');
    });

    it('rejects an unknown action', async () => {
        const { send, requests } = setup();
        await expect(send({ text: 'hi', localId: 'c', requestedAction: { v: 1, kind: 'shout' } })).resolves.toMatchObject({ ok: false });
        expect(requests).toEqual([]);
    });
});
