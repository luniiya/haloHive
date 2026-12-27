import { beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ findFirst: vi.fn() }));
vi.mock('@/storage/db', () => ({ db: { session: { findFirst: mocks.findFirst } } }));
import { registerVoiceRelayHandler } from './voiceRelayHandler';

describe('voice relay socket authorization', () => {
    beforeEach(() => { vi.resetAllMocks(); mocks.findFirst.mockResolvedValue({ id: 's' }); });
    it('forwards only joined, owned client audio to the agent room', async () => {
        const handlers = new Map<string, (...args: any[]) => void>();
        const sent = vi.fn();
        const socket = { connected: true, on: (event: string, fn: (...args: any[]) => void) => handlers.set(event, fn), join: vi.fn(), leave: vi.fn(), to: vi.fn(() => ({ volatile: { emit: sent }, emit: sent })) };
        const io = { in: () => ({ fetchSockets: vi.fn().mockResolvedValue([]) }), to: () => ({ to: () => ({ emit: vi.fn() }), emit: vi.fn() }) };
        registerVoiceRelayHandler(io as any, socket as any, 'owner', { connectionType:'user-scoped' } as any);
        const joined = await new Promise(resolve => handlers.get('voice-relay:join')!({sessionId:'s',role:'client'}, resolve));
        expect(joined).toEqual({ok:true});
        expect(mocks.findFirst).toHaveBeenCalledTimes(1);
        for (let i = 0; i < 50; i++) handlers.get('voice-relay:audio')!({ sessionId:'s', pcm: Buffer.from([1, 2]) });
        handlers.get('voice-relay:audio')!({ sessionId:'other', pcm: Buffer.from([1, 2]) });
        handlers.get('voice-relay:audio')!({ sessionId:'s', pcm: Buffer.alloc(1) });
        expect(sent).toHaveBeenCalledTimes(50);
        expect(sent).toHaveBeenCalledWith('voice-relay:audio', {sessionId:'s',pcm:Buffer.from([1,2])});
        expect(socket.to).toHaveBeenCalledWith('voice-relay:s:agent');
        expect(mocks.findFirst).toHaveBeenCalledTimes(1);
        const result = await new Promise(resolve => handlers.get('voice-relay:control')!({sessionId:'s',action:'start'}, resolve));
        expect(result).toEqual({ok:false});
        const clear = await new Promise(resolve => handlers.get('voice-relay:control')!({sessionId:'s',action:'clear'}, resolve));
        expect(clear).toEqual({ok:false});
        await new Promise(resolve => handlers.get('voice-relay:leave')!({sessionId:'s'}, resolve));
        handlers.get('voice-relay:audio')!({ sessionId:'s', pcm: Buffer.from([1, 2]) });
        expect(sent).toHaveBeenCalledTimes(50);
    });
    it('forwards agent clear in order and rejects agent start', async () => {
        const handlers = new Map<string, (...args: any[]) => void>();
        const sent = vi.fn();
        const socket = { connected: true, on: (event: string, fn: (...args: any[]) => void) => handlers.set(event, fn), join: vi.fn(), leave: vi.fn(), to: vi.fn(() => ({ emit: sent })) };
        const io = { in: () => ({ fetchSockets: vi.fn().mockResolvedValue([]) }), to: () => ({ to: () => ({ emit: vi.fn() }), emit: vi.fn() }) };
        registerVoiceRelayHandler(io as any, socket as any, 'owner', { connectionType:'session-scoped', sessionId:'s' } as any);
        await new Promise(resolve => handlers.get('voice-relay:join')!({sessionId:'s',role:'agent'}, resolve));
        handlers.get('voice-relay:control')!({sessionId:'s',action:'clear'});
        handlers.get('voice-relay:audio')!({sessionId:'s',pcm:Buffer.from([1,2])});
        expect(sent.mock.calls.map(call => call[0])).toEqual(['voice-relay:control', 'voice-relay:audio']);
        expect(sent).toHaveBeenCalledWith('voice-relay:control', {sessionId:'s',action:'clear'});
        expect(socket.to).toHaveBeenCalledWith('voice-relay:s:client');
        expect(mocks.findFirst).toHaveBeenCalledTimes(1);
        expect(await new Promise(resolve => handlers.get('voice-relay:control')!({sessionId:'s',action:'start'}, resolve))).toEqual({ok:false});
    });
});
