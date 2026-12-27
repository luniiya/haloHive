import { describe, expect, it } from 'vitest';
import { oppositeVoiceRole, parseVoiceAction, parseVoicePcm, parseVoiceRole, parseVoiceSession, voiceRoom } from './voiceRelayModel';
describe('voice relay validation', () => {
    it('validates identities, roles, and controls', () => {
        expect(parseVoiceSession({sessionId:'abc'})).toBe('abc');
        expect(parseVoiceSession({sessionId:' '})).toBeNull();
        expect(parseVoiceRole({role:'agent'})).toBe('agent');
        expect(parseVoiceRole({role:'other'})).toBeNull();
        expect(oppositeVoiceRole('agent')).toBe('client');
        expect(parseVoiceAction({action:'start'})).toBe('start');
        expect(parseVoiceAction({action:'clear'})).toBe('clear');
        expect(parseVoiceAction({action:'pause'})).toBeNull();
        expect(voiceRoom('a:b', 'client')).not.toBe(voiceRoom('a', 'client'));
    });
    it('accepts only bounded whole PCM samples', () => {
        expect(parseVoicePcm(new Uint8Array([0, 1]).buffer)).toEqual(Buffer.from([0, 1]));
        expect(parseVoicePcm(Buffer.alloc(32768))).toHaveLength(32768);
        expect(parseVoicePcm(Buffer.alloc(32770))).toBeNull();
        expect(parseVoicePcm(Buffer.alloc(1))).toBeNull();
        expect(parseVoicePcm('abc')).toBeNull();
    });
});
