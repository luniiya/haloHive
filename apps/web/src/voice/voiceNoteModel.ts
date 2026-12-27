/** Stateful linear resampler; retains the boundary sample between capture callbacks. */
export function createPcmEncoder(inputRate: number, outputRate = 16000, chunkSamples = 640) {
    if (!Number.isFinite(inputRate) || inputRate < outputRate || outputRate <= 0 || !Number.isInteger(chunkSamples) || chunkSamples <= 0) throw new Error('Unsupported audio sample rate');
    let input = new Float32Array(0);
    let position = 0;
    let output: number[] = [];
    const ratio = inputRate / outputRate;
    return {
        push(samples: Float32Array): ArrayBuffer[] {
            const merged = new Float32Array(input.length + samples.length); merged.set(input); merged.set(samples, input.length); input = merged;
            const chunks: ArrayBuffer[] = [];
            while (position + 1 < input.length) {
                const index = Math.floor(position), fraction = position - index;
                const sample = Math.max(-1, Math.min(1, input[index]! * (1 - fraction) + input[index + 1]! * fraction));
                output.push(sample < 0 ? Math.round(sample * 32768) : Math.round(sample * 32767));
                if (output.length === chunkSamples) {
                    const buffer = new ArrayBuffer(chunkSamples * 2); const view = new DataView(buffer);
                    output.forEach((value, i) => view.setInt16(i * 2, value, true)); chunks.push(buffer); output = [];
                }
                position += ratio;
            }
            const used = Math.min(Math.floor(position), Math.max(0, input.length - 1));
            input = input.slice(used); position -= used;
            return chunks;
        },
    };
}

// Keep the whole WAV within the machine readFile default (2,500,000 bytes).
export const NOTE_SECONDS = 75;
export const PCM_BYTES_PER_SECOND = 16000 * 2;

export function voiceNoteFile(chunks: ArrayBuffer[]): File {
    const bytes = chunks.reduce((sum, chunk) => sum + chunk.byteLength, 0);
    const header = new DataView(new ArrayBuffer(44));
    const tag = (offset: number, text: string) => {
        for (let i = 0; i < text.length; i++) header.setUint8(offset + i, text.charCodeAt(i));
    };
    tag(0, "RIFF");
    header.setUint32(4, bytes + 36, true);
    tag(8, "WAVEfmt ");
    header.setUint32(16, 16, true);
    header.setUint16(20, 1, true); // PCM
    header.setUint16(22, 1, true); // mono
    header.setUint32(24, 16000, true);
    header.setUint32(28, PCM_BYTES_PER_SECOND, true);
    header.setUint16(32, 2, true);
    header.setUint16(34, 16, true);
    tag(36, "data");
    header.setUint32(40, bytes, true);
    return new File([header, ...chunks], `voice-note-${Date.now()}.wav`, { type: "audio/wav" });
}
