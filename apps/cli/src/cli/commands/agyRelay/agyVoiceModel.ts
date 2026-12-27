import { isIP } from 'node:net';

export function parseLoopbackAddress(value: string): { host: string; port: number } {
  const match = /^(?:\[([^\]]+)\]|([^:]+)):(\d+)$/.exec(value);
  if (!match) throw new Error('Voice microphone address must be a loopback host and port');
  const host = match[1] ?? match[2];
  const port = Number(match[3]);
  const loopback = host === 'localhost' || host === '::1' || (isIP(host) === 4 && host.startsWith('127.'));
  if (!loopback || !Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Voice microphone address must be a loopback host and port');
  return { host, port };
}
export function isValidVoiceSink(value: string): boolean { return /^[a-zA-Z0-9_.-]+$/.test(value) && value.length <= 128; }
export function createPcmChunker(size = 1280): { push: (data: Buffer) => Buffer[]; reset: () => void } {
  if (!Number.isSafeInteger(size) || size <= 0 || size % 2 !== 0) throw new Error('Invalid PCM chunk size');
  let remainder = Buffer.alloc(0);
  return {
    push(data) {
      const joined = Buffer.concat([remainder, data]);
      const result: Buffer[] = [];
      let position = 0;
      while (position + size <= joined.length) { result.push(Buffer.from(joined.subarray(position, position + size))); position += size; }
      remainder = Buffer.from(joined.subarray(position));
      return result;
    },
    reset() { remainder = Buffer.alloc(0); },
  };
}

/** Incrementally decode JETSKI speaker frames, including split headers and payloads. */
export function createSpeakerFrameParser(onFrame: (type: number, payload: Buffer) => void) {
  let pending = Buffer.alloc(0);
  return (data: Buffer) => {
    pending = Buffer.concat([pending, data]);
    while (pending.length >= 5) {
      const length = pending.readUInt32LE(1);
      if (length > 0x100000) throw new Error('Speaker frame too large');
      if (pending.length < 5 + length) return;
      const type = pending[0]!;
      const payload = pending.subarray(5, 5 + length);
      pending = Buffer.from(pending.subarray(5 + length));
      onFrame(type, payload);
    }
  };
}

/** Resample a continuous s16le stream, retaining samples across frame boundaries. */
export function createPcmResampler(inputRate: number, outputRate = 16000) {
  let input = Buffer.alloc(0);
  let position = 0;
  const ratio = inputRate / outputRate;
  return {
    push(data: Buffer): Buffer {
      input = Buffer.concat([input, data]);
      const values: number[] = [];
      const samples = Math.floor(input.length / 2);
      while (position < samples && (Number.isInteger(position) || Math.floor(position) + 1 < samples)) {
        const index = Math.floor(position), fraction = position - index;
        const a = input.readInt16LE(index * 2);
        const b = fraction ? input.readInt16LE((index + 1) * 2) : a;
        values.push(Math.round(a + (b - a) * fraction));
        position += ratio;
      }
      const used = Math.min(Math.floor(position), samples);
      input = Buffer.from(input.subarray(used * 2));
      position -= used;
      const result = Buffer.allocUnsafe(values.length * 2);
      values.forEach((value, i) => result.writeInt16LE(value, i * 2));
      return result;
    },
    reset() { input = Buffer.alloc(0); position = 0; },
  };
}
