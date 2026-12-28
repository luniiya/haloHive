/** Stateful linear resampler; retains the boundary sample between capture callbacks. */
export function createPcmEncoder(inputRate: number, outputRate = 16000, chunkSamples = 640) {
    if (!Number.isFinite(inputRate) || inputRate < outputRate || outputRate <= 0 || !Number.isInteger(chunkSamples) || chunkSamples <= 0) throw new Error('Unsupported audio sample rate');
    let input = new Float32Array(0);
    // Integer phase avoids accumulating fractional sample errors at 44.1 kHz.
    let phase = 0;
    let output: number[] = [];
    return {
        push(samples: Float32Array, final = false): ArrayBuffer[] {
            const merged = new Float32Array(input.length + samples.length); merged.set(input); merged.set(samples, input.length); input = merged;
            const chunks: ArrayBuffer[] = [];
            function emit() {
                const buffer = new ArrayBuffer(output.length * 2);
                const view = new DataView(buffer);
                output.forEach((value, i) => view.setInt16(i * 2, value, true));
                chunks.push(buffer);
                output = [];
            }
            while (phase < (input.length - (final ? 0 : 1)) * outputRate) {
                const position = phase / outputRate;
                const index = Math.floor(position), fraction = position - index;
                const sample = Math.max(-1, Math.min(1, input[index]! * (1 - fraction) + (input[index + 1] ?? input[index]!) * fraction));
                output.push(sample < 0 ? Math.round(sample * 32768) : Math.round(sample * 32767));
                if (output.length === chunkSamples) emit();
                phase += inputRate;
            }
            if (final && output.length) emit();
            const used = Math.min(Math.floor(phase / outputRate), Math.max(0, input.length - 1));
            input = input.slice(used); phase -= used * outputRate;
            return chunks;
        },
    };
}

export const NOTE_SECONDS = 300;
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

// Measure the actual 40 ms WAV frames, ignoring DC offset from a stuck input.
export function createNoteMeter() {
    let energy = 0;
    let count = 0;
    let peak = 0;
    let strongestRms = 0;
    return {
        push(chunk: ArrayBuffer) {
            const pcm = new DataView(chunk);
            const length = chunk.byteLength / 2;
            let sum = 0;
            let squares = 0;
            let low = 1;
            let high = -1;
            for (let i = 0; i < length; i++) {
                const sample = pcm.getInt16(i * 2, true) / 32768;
                sum += sample;
                squares += sample * sample;
                low = Math.min(low, sample);
                high = Math.max(high, sample);
            }
            const mean = sum / length;
            const power = Math.max(0, squares / length - mean * mean);
            const rms = Math.sqrt(power);
            energy += power * length;
            count += length;
            peak = Math.max(peak, high - mean, mean - low);
            strongestRms = Math.max(strongestRms, rms);
            // Log scale from -60 to -12 dBFS.
            return Math.min(1, Math.max(0, (20 * Math.log10(rms) + 60) / 48));
        },
        get silent() {
            // A quiet phrase surrounded by long pauses can have very low overall RMS.
            return peak < 0.008 && strongestRms < 0.002 && (!count || Math.sqrt(energy / count) < 0.0015);
        },
    };
}
