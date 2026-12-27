import { describe, expect, it } from 'vitest';
import { createPcmEncoder, voiceNoteFile } from './voiceNoteModel';
describe('voice PCM', () => {
    it('encodes signed little endian and clips values', () => {
        const encoder = createPcmEncoder(16000,16000,2);
        const chunk = encoder.push(new Float32Array([-2, 2, 0]))[0]!;
        expect([...new Uint8Array(chunk)]).toEqual([0,128,255,127]);
    });
    it('resamples continuously across capture buffers', () => {
        const samples = Float32Array.from({ length: 13 }, (_, i) => i / 12);
        const whole = createPcmEncoder(48000,16000,2).push(samples);
        const split = createPcmEncoder(48000,16000,2);
        const parts = [...split.push(samples.slice(0, 5)), ...split.push(samples.slice(5))];
        expect(parts.map(b => [...new Uint8Array(b)])).toEqual(whole.map(b => [...new Uint8Array(b)]));
        expect(whole).toHaveLength(2);
    });
    it('rejects unsupported rates', () => expect(() => createPcmEncoder(8000)).toThrow());
});

it("wraps 30 seconds in a mono 16 kHz PCM WAV under one MB", async () => {
    const file = voiceNoteFile([new ArrayBuffer(960000)]);
    expect(file.name).toMatch(/^voice-note-\d+\.wav$/);
    expect(file.type).toBe("audio/wav");
    expect(file.size).toBe(960044);
    const header = new DataView(await file.slice(0, 44).arrayBuffer());
    const ascii = (start: number, length: number) => new TextDecoder().decode(new Uint8Array(header.buffer, start, length));
    expect(ascii(0, 4)).toBe("RIFF");
    expect(ascii(8, 8)).toBe("WAVEfmt ");
    expect(ascii(36, 4)).toBe("data");
    expect([4, 16, 24, 28, 40].map(i => header.getUint32(i, true))).toEqual([960036, 16, 16000, 32000, 960000]);
    expect([20, 22, 32, 34].map(i => header.getUint16(i, true))).toEqual([1, 1, 2, 16]);
});
