import { EventEmitter } from 'node:events';
import { beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ createServer: vi.fn() }));
vi.mock('node:net', async importOriginal => ({ ...await importOriginal<typeof import('node:net')>(), createServer: mocks.createServer }));
import { startAgyVoiceBridge } from './agyVoiceBridge';

function client() {
  const result = Object.assign(new EventEmitter(), { destroyed: false, writableLength: 0, write: vi.fn(), end: vi.fn(), destroy: vi.fn() });
  result.destroy.mockImplementation(() => { result.destroyed = true; result.emit('close'); });
  return result;
}
function frame(type: number, payload = Buffer.alloc(0)) {
  const header = Buffer.alloc(5); header[0] = type; header.writeUInt32LE(payload.length, 1);
  return Buffer.concat([header, payload]);
}

describe('agy voice bridge', () => {
  beforeEach(() => vi.resetAllMocks());
  it('handles a speaker and microphone concurrently and resets buffered audio on clear', async () => {
    const server = Object.assign(new EventEmitter(), { listen: vi.fn((_p, _h, ready) => ready()), close: vi.fn(done => done()) });
    mocks.createServer.mockImplementation(handler => { server.on('connection', handler); return server; });
    const socket = Object.assign(new EventEmitter(), { connected: true, volatile: { emit: vi.fn() } });
    const emit = vi.spyOn(socket, 'emit');
    const session = { onSessionTransport: (fn: (value: unknown) => void) => { fn(socket); return vi.fn(); } };
    const close = await startAgyVoiceBridge({ session: session as any, sessionId:'s', micAddress:'127.0.0.1:4713', sink:'neon_voice', startVoice: vi.fn().mockResolvedValue(undefined) });
    socket.emit('voice-relay:control', { sessionId:'s', action:'start' });
    await Promise.resolve();
    const mic = client(); server.emit('connection', mic);
    const pcm = Buffer.from([1, 2]); socket.emit('voice-relay:audio', { sessionId:'s', pcm });
    expect(mic.write).toHaveBeenCalledWith(pcm);
    const speaker = client(); server.emit('connection', speaker);
    speaker.emit('data', Buffer.from('JETSKI-AUDIO/1 spe'));
    speaker.emit('data', Buffer.from('aker rate=24000\n'));
    expect(speaker.write).toHaveBeenCalledWith('\nJETSKI-AUDIO/1 OK\n');
    expect(mic.destroy).not.toHaveBeenCalled();
    const samples = Buffer.alloc(2880); for (let i = 0; i < 1440; i++) samples.writeInt16LE(i * 2, i * 2);
    const encoded = frame(0x41, samples);
    speaker.emit('data', encoded.subarray(0, 3)); speaker.emit('data', encoded.subarray(3, 73)); speaker.emit('data', encoded.subarray(73));
    const expected = Buffer.alloc(1920); for (let i = 0; i < 960; i++) expected.writeInt16LE(i * 3, i * 2);
    expect(emit).toHaveBeenCalledWith('voice-relay:audio', { sessionId:'s', pcm: expected });
    speaker.emit('data', frame(0x41, samples.subarray(0, 1440)));
    speaker.emit('data', frame(0x43));
    expect(emit).toHaveBeenCalledWith('voice-relay:control', { sessionId:'s', action:'clear' });
    speaker.emit('data', encoded);
    expect(emit.mock.calls.filter(call => call[0] === 'voice-relay:audio' && (call[1] as any).pcm.length === 1920)).toHaveLength(2);
    expect(socket.volatile.emit).not.toHaveBeenCalled();
    socket.emit('voice-relay:audio', { sessionId:'s', pcm }); expect(mic.write).toHaveBeenLastCalledWith(pcm);
    socket.emit('voice-relay:status', { sessionId:'s', clientConnected:false });
    speaker.emit('data', encoded); expect(emit.mock.calls.filter(call => call[0] === 'voice-relay:audio' && (call[1] as any).pcm.length === 1920)).toHaveLength(2);
    await close();
  });
  it.each(['control', 'status', 'disconnect', 'cleanup'])('stops active voice once on %s', async reason => {
    const server = Object.assign(new EventEmitter(), { listen: vi.fn((_p, _h, ready) => ready()), close: vi.fn(done => done()) });
    mocks.createServer.mockImplementation(handler => { server.on('connection', handler); return server; });
    const socket = Object.assign(new EventEmitter(), { connected: true });
    const stopVoice = vi.fn().mockResolvedValue(undefined);
    const session = { onSessionTransport: (fn: (value: unknown) => void) => { fn(socket); return vi.fn(); } };
    const close = await startAgyVoiceBridge({ session: session as any, sessionId:'s', micAddress:'127.0.0.1:4713', sink:'x', startVoice: async () => {}, stopVoice });
    socket.emit('voice-relay:control', { sessionId:'s', action:'stop' });
    expect(stopVoice).not.toHaveBeenCalled();
    socket.emit('voice-relay:control', { sessionId:'s', action:'start' });
    if (reason === 'control') socket.emit('voice-relay:control', { sessionId:'s', action:'stop' });
    if (reason === 'status') socket.emit('voice-relay:status', { sessionId:'s', clientConnected:false });
    if (reason === 'disconnect') socket.emit('disconnect');
    if (reason === 'cleanup') await close();
    expect(stopVoice).toHaveBeenCalledOnce();
    socket.emit('voice-relay:control', { sessionId:'s', action:'stop' });
    socket.emit('voice-relay:status', { sessionId:'s', clientConnected:false });
    socket.emit('disconnect');
    if (reason !== 'cleanup') await close();
    expect(stopVoice).toHaveBeenCalledOnce();
  });
  it('upgrades a silent connection after the classification timeout before sending PCM', async () => {
    vi.useFakeTimers();
    try {
      const server = Object.assign(new EventEmitter(), { listen: vi.fn((_p, _h, ready) => ready()), close: vi.fn(done => done()) });
      mocks.createServer.mockImplementation(handler => { server.on('connection', handler); return server; });
      const close = await startAgyVoiceBridge({ session: { onSessionTransport: () => () => {} } as any, sessionId:'s', micAddress:'127.0.0.1:4713', sink:'x', startVoice: async () => {} });
      const peer = client(); server.emit('connection', peer); vi.advanceTimersByTime(75);
      peer.emit('data', Buffer.from('JETSKI-AUDIO/1 speaker rate=16000\n'));
      expect(peer.write).toHaveBeenCalledWith('\nJETSKI-AUDIO/1 OK\n');
      await close();
    } finally { vi.useRealTimers(); }
  });
  it('rejects invalid hellos and oversized frames', async () => {
    const server = Object.assign(new EventEmitter(), { listen: vi.fn((_p, _h, ready) => ready()), close: vi.fn(done => done()) }); mocks.createServer.mockImplementation(handler => { server.on('connection', handler); return server; });
    const close = await startAgyVoiceBridge({ session: { onSessionTransport: () => () => {} } as any, sessionId:'s', micAddress:'127.0.0.1:4713', sink:'x', startVoice: async () => {} });
    for (const hello of ['JETSKI-AUDIO/1 speaker rate=999\n', 'bad hello\n']) {
      const peer = client(); server.emit('connection', peer); peer.emit('data', Buffer.from(hello)); expect(peer.end).toHaveBeenCalledWith('\nJETSKI-AUDIO/1 ERR invalid speaker hello\n');
    }
    const peer = client(); server.emit('connection', peer); peer.emit('data', Buffer.from('JETSKI-AUDIO/1 speaker rate=16000\n'));
    const header = Buffer.alloc(5); header[0] = 0x41; header.writeUInt32LE(0x100001, 1); peer.emit('data', header); expect(peer.destroy).toHaveBeenCalled();
    await close();
  });
});
