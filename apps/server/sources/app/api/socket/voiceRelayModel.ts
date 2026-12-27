export type VoiceRole = 'client' | 'agent';
export const VOICE_MAX_CHUNK_BYTES = 32 * 1024;
export function voiceRoom(sessionId: string, role: VoiceRole): string {
    return `voice-relay:${encodeURIComponent(sessionId)}:${role}`;
}
export function parseVoiceSession(value: unknown): string | null {
    if (!value || typeof value !== 'object') return null;
    const id = (value as { sessionId?: unknown }).sessionId;
    return typeof id === 'string' && id.length > 0 && id.length <= 256 && id.trim() === id ? id : null;
}
export function parseVoiceRole(value: unknown): VoiceRole | null {
    if (!value || typeof value !== 'object') return null;
    const role = (value as { role?: unknown }).role;
    return role === 'agent' || role === 'client' ? role : null;
}
export function parseVoicePcm(value: unknown): Buffer | null {
    let buffer: Buffer;
    if (Buffer.isBuffer(value)) buffer = value;
    else if (value instanceof ArrayBuffer) buffer = Buffer.from(value);
    else if (ArrayBuffer.isView(value)) buffer = Buffer.from(value.buffer, value.byteOffset, value.byteLength);
    else return null;
    return buffer.length > 0 && buffer.length <= VOICE_MAX_CHUNK_BYTES && buffer.length % 2 === 0 ? buffer : null;
}
export function oppositeVoiceRole(role: VoiceRole): VoiceRole { return role === 'agent' ? 'client' : 'agent'; }
export function parseVoiceAction(value: unknown): 'start' | 'stop' | 'clear' | null {
    if (!value || typeof value !== 'object') return null;
    const action = (value as { action?: unknown }).action;
    return action === 'start' || action === 'stop' || action === 'clear' ? action : null;
}
