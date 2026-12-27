import { createPcmEncoder, NOTE_SECONDS, PCM_BYTES_PER_SECOND, voiceNoteFile } from "./voiceNoteModel";

export function recordNote(onProgress: (seconds: number) => void, onFailure: () => void) {
    const chunks: ArrayBuffer[] = [];
    let context: AudioContext | undefined;
    let stream: MediaStream | undefined;
    let processor: ScriptProcessorNode | undefined;
    let closed = false;

    function close() {
        if (closed) return;
        closed = true;
        processor?.disconnect();
        stream?.getTracks().forEach(track => track.stop());
        void context?.close().catch(() => {});
    }

    async function start() {
        // Resume inside the tap gesture, before the microphone permission prompt.
        const audio = context = new AudioContext();
        await audio.resume();
        if (closed) return;
        const mic = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1 } });
        if (closed) {
            mic.getTracks().forEach(track => track.stop());
            return;
        }
        stream = mic;
        const encoder = createPcmEncoder(audio.sampleRate);
        const source = audio.createMediaStreamSource(mic);
        const node = processor = audio.createScriptProcessor(1024, 1, 1);
        let bytes = 0;
        let elapsed = -1;
        node.onaudioprocess = event => {
            if (closed) return;
            for (const chunk of encoder.push(event.inputBuffer.getChannelData(0))) {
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
        mic.getAudioTracks()[0]?.addEventListener("ended", () => {
            if (closed) return;
            close();
            onFailure();
        });
        source.connect(node);
        // Only read the input. The output buffer stays silent.
        node.connect(audio.destination);
    }

    void start().catch(() => {
        if (closed) return;
        close();
        onFailure();
    });
    return { close, finish() {
        close();
        return chunks.length ? voiceNoteFile(chunks) : null;
    } };
}
