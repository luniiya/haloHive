import { createNoteMeter, createPcmEncoder, NOTE_SECONDS, PCM_BYTES_PER_SECOND, voiceNoteFile } from "./voiceNoteModel";

export function recordNote(onProgress: (seconds: number) => void, onFailure: () => void, onLevel?: (level: number) => void) {
    const chunks: ArrayBuffer[] = [];
    let context: AudioContext | undefined;
    let stream: MediaStream | undefined;
    let processor: ScriptProcessorNode | undefined;
    const meter = createNoteMeter();
    let encoder: ReturnType<typeof createPcmEncoder> | undefined;
    let source: MediaStreamAudioSourceNode | undefined;
    let watchdog: ReturnType<typeof setTimeout> | undefined;
    let closed = false;

    function close() {
        if (closed) return;
        closed = true;
        clearTimeout(watchdog);
        source?.disconnect();
        processor?.disconnect();
        stream?.getTracks().forEach(track => track.stop());
        void context?.close().catch(() => {});
    }

    function fail() {
        if (closed) return;
        close();
        onFailure();
    }

    function watchCapture() {
        clearTimeout(watchdog);
        watchdog = setTimeout(fail, 3000);
    }

    async function start() {
        // Resume inside the tap gesture, before the microphone permission prompt.
        const audio = context = new AudioContext();
        watchCapture();
        await audio.resume();
        clearTimeout(watchdog);
        if (closed) return;
        if (audio.state !== "running") return fail();
        let mic: MediaStream;
        try {
            mic = await navigator.mediaDevices.getUserMedia({
                audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
            });
        } catch (error) {
            if (closed || !(error instanceof TypeError || (error instanceof DOMException &&
                ["OverconstrainedError", "NotSupportedError"].includes(error.name)))) throw error;
            mic = await navigator.mediaDevices.getUserMedia({ audio: true });
        }
        if (closed) {
            mic.getTracks().forEach(track => track.stop());
            return;
        }
        stream = mic;
        const track = mic.getAudioTracks()[0];
        if (!track || track.readyState === "ended" || track.muted || audio.state !== "running") return fail();
        track.addEventListener("ended", fail);
        track.addEventListener("mute", fail);
        audio.onstatechange = () => {
            if (audio.state !== "running") fail();
        };
        watchCapture();
        const pcm = encoder = createPcmEncoder(audio.sampleRate);
        source = audio.createMediaStreamSource(mic);
        const node = processor = audio.createScriptProcessor(1024, 1, 1);
        let bytes = 0;
        let elapsed = -1;
        node.onaudioprocess = event => {
            if (closed) return;
            for (const chunk of pcm.push(event.inputBuffer.getChannelData(0))) {
                watchCapture();
                const level = meter.push(chunk);
                onLevel?.(level);
                chunks.push(chunk);
                bytes += chunk.byteLength;
                const seconds = Math.floor(bytes / PCM_BYTES_PER_SECOND);
                if (seconds !== elapsed) onProgress(elapsed = seconds);
                if (seconds >= NOTE_SECONDS) {
                    close();
                    break;
                }
            }
        };
        source.connect(node);
        // Only read the input. The output buffer stays silent.
        node.connect(audio.destination);
    }

    void start().catch(fail);
    return {
        close,
        get silent() { return meter.silent; },
        finish() {
            if (!closed && encoder) {
                for (const chunk of encoder.push(new Float32Array(0), true)) {
                    meter.push(chunk);
                    chunks.push(chunk);
                }
            }
            close();
            return chunks.length ? voiceNoteFile(chunks) : null;
        },
    };
}
