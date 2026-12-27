import { describe, expect, it } from 'vitest';
import { createPcmChunker, isValidVoiceSink, parseLoopbackAddress } from './agyVoiceModel';
describe('voice relay models', () => {
  it('accepts only loopback addresses with valid ports', () => {
    expect(parseLoopbackAddress('127.0.0.1:4713')).toEqual({host:'127.0.0.1',port:4713});
    expect(parseLoopbackAddress('[::1]:12')).toEqual({host:'::1',port:12});
    expect(() => parseLoopbackAddress('0.0.0.0:4713')).toThrow();
    expect(() => parseLoopbackAddress('127.0.0.999:9')).toThrow();
    expect(() => parseLoopbackAddress('localhost:0')).toThrow();
  });
  it('guards sink names', () => { expect(isValidVoiceSink('neon_voice')).toBe(true); expect(isValidVoiceSink('x;rm')).toBe(false); });
  it('chunks PCM without losing partial buffers', () => {
    const chunker = createPcmChunker(4);
    expect(chunker.push(Buffer.from([1,2,3]))).toEqual([]);
    expect(chunker.push(Buffer.from([4,5,6,7,8,9]))).toEqual([Buffer.from([1,2,3,4]),Buffer.from([5,6,7,8])]);
    chunker.reset(); expect(chunker.push(Buffer.from([2,3,4,5]))).toEqual([Buffer.from([2,3,4,5])]);
    expect(() => createPcmChunker(3)).toThrow();
  });
});

describe('speaker PCM resampling', () => {
  it('retains odd bytes and interpolation state across arbitrary boundaries', async () => {
    const { createPcmResampler } = await import('./agyVoiceModel');
    const input = Buffer.alloc(962); for (let i = 0; i < 481; i++) input.writeInt16LE(i * 2, i * 2);
    const resampler = createPcmResampler(24000);
    const output = Buffer.concat([resampler.push(input.subarray(0, 17)), resampler.push(input.subarray(17, 211)), resampler.push(input.subarray(211))]);
    expect(output.length).toBe(642);
    for (let i = 0; i < 321; i++) expect(output.readInt16LE(i * 2)).toBe(i * 3);
  });
});
