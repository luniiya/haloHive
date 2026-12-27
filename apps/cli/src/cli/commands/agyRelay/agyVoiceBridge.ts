import { createServer, type Socket as TcpSocket } from 'node:net';
import type { Socket } from 'socket.io-client';
import type { ApiSessionClient } from '@/api/session/sessionClient';
import { createPcmChunker, createPcmResampler, createSpeakerFrameParser, parseLoopbackAddress } from './agyVoiceModel';

type VoiceSocket = Socket;
export async function startAgyVoiceBridge(opts: { session: ApiSessionClient; sessionId: string; micAddress: string; sink: string; startVoice: () => Promise<void>; stopVoice?: () => Promise<void> }): Promise<() => Promise<void>> {
  const address = parseLoopbackAddress(opts.micAddress);
  let mic: TcpSocket | null = null;
  let pendingMic: (() => void) | null = null;
  let socket: VoiceSocket | null = null;
  let running = false;
  let generation = 0;
  const clients = new Set<TcpSocket>();
  const resets = new Set<() => void>();
  const server = createServer(client => {
    clients.add(client);
    let mode: 'pending' | 'mic' | 'speaker' = 'pending';
    let wrotePcm = false;
    let hello = Buffer.alloc(0);
    let parseFrames: ((data: Buffer) => void) | null = null;
    const chunker = createPcmChunker(1920);
    let resetAudio = () => chunker.reset();
    const reset = () => resetAudio();
    resets.add(reset);
    const claimMic = () => {
      if (mode !== 'pending') return;
      mode = 'mic';
      if (mic !== client) { mic?.destroy(); mic = client; }
    };
    const claimIfSilent = () => { if (hello.length === 0) claimMic(); };
    pendingMic = claimIfSilent;
    const timer = setTimeout(() => { if (!mic) claimIfSilent(); }, 75);
    client.on('data', (data: Buffer) => {
      if (mode === 'speaker') {
        try { parseFrames!(data); } catch { client.destroy(); }
        return;
      }
      if (wrotePcm) { client.destroy(); return; }
      if (pendingMic === claimIfSilent) pendingMic = null;
      hello = Buffer.concat([hello, data]);
      const end = hello.indexOf(10);
      if (end < 0 && hello.length <= 128) return;
      clearTimeout(timer);
      const match = end >= 0 && end <= 128 ? /^JETSKI-AUDIO\/1 speaker rate=(\d+)\r?$/.exec(hello.subarray(0, end).toString('ascii')) : null;
      const rate = match ? Number(match[1]) : 0;
      if (!match || !Number.isSafeInteger(rate) || rate < 8000 || rate > 96000) { client.end('\nJETSKI-AUDIO/1 ERR invalid speaker hello\n'); return; }
      if (mic === client) mic = null;
      mode = 'speaker';
      const resampler = createPcmResampler(rate);
      resetAudio = () => { resampler.reset(); chunker.reset(); };
      parseFrames = createSpeakerFrameParser((type, payload) => {
        if (type === 0x43) { resetAudio(); if (socket?.connected) socket.emit('voice-relay:control', { sessionId: opts.sessionId, action: 'clear' }); return; }
        if (type !== 0x41) throw new Error('Unknown speaker frame');
        if (!running) { resetAudio(); return; }
        for (const pcm of chunker.push(resampler.push(payload))) {
          if (socket?.connected && running) socket.emit('voice-relay:audio', { sessionId: opts.sessionId, pcm });
        }
      });
      client.write('\nJETSKI-AUDIO/1 OK\n');
      try { parseFrames(hello.subarray(end + 1)); } catch { client.destroy(); }
      hello = Buffer.alloc(0);
    });
    client.on('error', () => {});
    client.on('close', () => { clearTimeout(timer); clients.delete(client); resets.delete(reset); if (pendingMic === claimIfSilent) pendingMic = null; if (mic === client) mic = null; });
    // A microphone may receive audio before the classification timeout expires.
    client.on('voice-mic-write', () => { wrotePcm = true; });
  });
  await new Promise<void>((resolve, reject) => { server.once('error', reject); server.listen(address.port, address.host, () => { server.off('error', reject); resolve(); }); });
  server.on('error', error => console.error('Voice microphone server error:', error));
  const stop = () => {
    const wasRunning = running;
    generation++; running = false; for (const reset of resets) reset();
    if (wasRunning) void opts.stopVoice?.().catch(error => console.error('Could not stop agy voice:', error));
  };
  const start = async () => {
    if (running) return;
    running = true; const epoch = ++generation;
    try {
      await opts.startVoice();
      if (!running || epoch !== generation) return;
    } catch (error) { console.error('Could not start agy voice:', error); if (epoch === generation) stop(); }
  };
  const onControl = (data: { sessionId?: unknown; action?: unknown }) => { if (data?.sessionId === opts.sessionId) { if (data.action === 'start') void start(); else if (data.action === 'stop') stop(); } };
  const onAudio = (data: { sessionId?: unknown; pcm?: unknown }) => {
    if (data?.sessionId !== opts.sessionId) return;
    if (!mic) pendingMic?.();
    if (!mic || mic.destroyed) return;
    const pcm = data.pcm;
    if ((Buffer.isBuffer(pcm) || pcm instanceof ArrayBuffer) && pcm.byteLength > 0 && pcm.byteLength <= 32768 && pcm.byteLength % 2 === 0 && mic.writableLength < 65536) { mic.emit('voice-mic-write'); mic.write(Buffer.isBuffer(pcm) ? pcm : Buffer.from(pcm as ArrayBuffer)); }
  };
  const onStatus = (data: { sessionId?: unknown; clientConnected?: unknown }) => { if (data?.sessionId === opts.sessionId && data.clientConnected === false) stop(); };
  const join = () => socket?.emit('voice-relay:join', { sessionId: opts.sessionId, role: 'agent' });
  const disconnect = () => stop();
  const unbindSocket = () => { if (!socket) return; socket.off('connect', join); socket.off('disconnect', disconnect); socket.off('voice-relay:control', onControl); socket.off('voice-relay:audio', onAudio); socket.off('voice-relay:status', onStatus); };
  const unsubscribe = opts.session.onSessionTransport(transport => {
    unbindSocket(); stop(); socket = transport as unknown as VoiceSocket;
    socket.on('connect', join); socket.on('disconnect', disconnect); socket.on('voice-relay:control', onControl); socket.on('voice-relay:audio', onAudio); socket.on('voice-relay:status', onStatus);
    if (socket.connected) join();
  });
  return async () => { unsubscribe(); socket?.emit('voice-relay:leave', { sessionId: opts.sessionId }); unbindSocket(); stop(); for (const client of clients) client.destroy(); await new Promise<void>(resolve => server.close(() => resolve())); };
}
