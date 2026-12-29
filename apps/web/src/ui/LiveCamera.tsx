import { useEffect, useRef, useState } from "react";
import { t } from "@/i18n";
import { MAX_ATTACHMENT_BYTES } from "@/sessions/attachmentsModel";
import { captureFrame, clipFile, FEED_INTERVAL, recordingType } from "@/sessions/videoStreamModel";
import { IconCamera, IconClose, IconRotate } from "./icons";
import "./LiveCamera.css";

type Props = {
    onClose: () => void;
    onSend: (text: string, files: File[]) => void | Promise<boolean | undefined>;
};

function stopTracks(stream?: MediaStream | null) {
    stream?.getTracks().forEach(track => track.stop());
}

export function LiveCamera({ onClose, onSend }: Props) {
    const preview = useRef<HTMLVideoElement>(null);
    const recorder = useRef<MediaRecorder | null>(null);
    const requestedClip = useRef<MediaRecorder | null>(null);
    const sending = useRef(false);
    const [front, setFront] = useState(false);
    const [ready, setReady] = useState(false);
    const [error, setError] = useState("");
    const [live, setLive] = useState(false);
    const [busy, setBusy] = useState(false);
    const [elapsed, setElapsed] = useState<number | null>(null);
    const [caption, setCaption] = useState("");
    const type = typeof MediaRecorder !== "undefined" && recordingType(m => MediaRecorder.isTypeSupported(m));

    useEffect(() => {
        const video = preview.current!;
        let disposed = false;
        let stream: MediaStream | undefined;
        function cancelRecording() {
            const active = recorder.current;
            recorder.current = null;
            requestedClip.current = null;
            if (active) {
                if (active.state !== "inactive") active.stop();
                active.stream.getAudioTracks().forEach(track => track.stop());
            }
        }
        function unavailable() {
            if (disposed) return;
            cancelRecording();
            setElapsed(null);
            setReady(false);
            setLive(false);
            setError(t("cameraFailed"));
            stopTracks(stream);
        }
        async function open() {
            try {
                stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: front ? "user" : "environment" } });
                if (disposed) return stopTracks(stream);
                stream.getVideoTracks()[0]!.onended = unavailable;
                video.srcObject = stream;
                await video.play();
            } catch {
                unavailable();
            }
        }
        void open();
        return () => {
            disposed = true;
            cancelRecording();
            stopTracks(stream);
            video.srcObject = null;
        };
    }, [front]);

    useEffect(() => {
        function hide() {
            if (document.hidden) onClose();
        }
        document.addEventListener("visibilitychange", hide);
        return () => document.removeEventListener("visibilitychange", hide);
    }, [onClose]);

    async function send(file: File, automatic: boolean) {
        try {
            if (await onSend(automatic ? "" : caption.trim(), [file]) === false) throw new Error();
            if (!automatic) setCaption("");
        } catch {
            setLive(false);
            setError(t("sendFailed"));
        }
    }

    async function snap(automatic: boolean, cancelled = () => false) {
        const video = preview.current;
        if (!video || document.hidden || sending.current) return;
        sending.current = true;
        setBusy(true);
        setError("");
        try {
            const frame = await captureFrame(video);
            if (!cancelled() && video.srcObject && !document.hidden) await send(frame, automatic);
        } catch {
            setLive(false);
            setError(t("cameraFailed"));
        } finally {
            sending.current = false;
            setBusy(false);
        }
    }

    // Keep the cadence stable across transcript updates and caption edits.
    const latestSnap = useRef(snap);
    useEffect(() => { latestSnap.current = snap; });
    useEffect(() => {
        if (!live) return;
        let cancelled = false;
        const timer = window.setInterval(() => void latestSnap.current(true, () => cancelled), FEED_INTERVAL);
        return () => {
            cancelled = true;
            window.clearInterval(timer);
        };
    }, [live]);

    const recording = elapsed !== null && elapsed >= 0;
    useEffect(() => {
        if (!recording) return;
        const start = Date.now();
        const timer = window.setInterval(() => setElapsed(Math.floor((Date.now() - start) / 1000)), 1000);
        return () => window.clearInterval(timer);
    }, [recording]);

    async function record() {
        const video = preview.current;
        const stream = video?.srcObject as MediaStream | null;
        if (!stream || !type) return;
        setError("");
        setElapsed(-1);
        let mic: MediaStream | undefined;
        try {
            mic = await navigator.mediaDevices.getUserMedia({ audio: true });
            if (video?.srcObject !== stream || !stream.active) return stopTracks(mic);
            const combined = new MediaStream([...stream.getVideoTracks(), ...mic.getAudioTracks()]);
            const active = new MediaRecorder(combined, { mimeType: type, videoBitsPerSecond: 1_500_000 });
            const parts: Blob[] = [];
            let bytes = 0;
            let failed = false;
            active.ondataavailable = ({ data }) => {
                bytes += data.size;
                if (bytes <= MAX_ATTACHMENT_BYTES) parts.push(data);
                else if (active.state === "recording") active.stop();
            };
            active.onerror = () => { failed = true; };
            active.onstop = async () => {
                stopTracks(mic);
                if (recorder.current !== active) return;
                recorder.current = null;
                setElapsed(null);
                const requested = requestedClip.current === active;
                requestedClip.current = null;
                if (bytes > MAX_ATTACHMENT_BYTES) return setError(t("fileTooLarge").replace("{name}", t("liveCamera")));
                const file = clipFile(parts, active.mimeType || type);
                if (!requested || failed || !file) return setError(t("cameraFailed"));
                setBusy(true);
                await send(file, false);
                setBusy(false);
            };
            active.start(1000);
            recorder.current = active;
            setElapsed(0);
        } catch {
            stopTracks(mic);
            setElapsed(null);
            setError(t("recordAudioFailed"));
        }
    }

    const locked = !ready || busy || elapsed !== null || live;
    return <section className="live-camera" aria-label={t("liveCamera")}>
        <div className="camera-view">
            <video ref={preview} autoPlay playsInline muted onPlaying={() => setReady(true)} />
            <div className="camera-top">
                <button type="button" disabled={locked} aria-label={t("flipCamera")} onClick={() => {
                    setReady(false);
                    setError("");
                    setFront(!front);
                }}><IconRotate /></button>
                {live && <strong role="status">LIVE</strong>}
                {recording && <strong role="timer">{Math.floor(elapsed / 60)}:{String(elapsed % 60).padStart(2, "0")}</strong>}
                {!live && (busy || elapsed === -1 || (!ready && !error)) && <span>{busy ? t("sending") : t("loading")}</span>}
                <button type="button" aria-label={t("close")} onClick={onClose}><IconClose /></button>
            </div>
            {error && <div role="alert">{error}</div>}
        </div>
        <input aria-label={t("messagePlaceholder")} placeholder={t("messagePlaceholder")} value={caption}
            disabled={busy || elapsed !== null || live} onChange={e => setCaption(e.target.value)} />
        <div className="camera-actions">
            <button type="button" disabled={locked} onClick={() => void snap(false)}><IconCamera />{t("snapSend")}</button>
            {type && <button type="button" disabled={!recording && locked} onClick={() => {
                if (!recording) void record();
                else if (recorder.current?.state === "recording") {
                    requestedClip.current = recorder.current;
                    recorder.current.stop();
                }
            }}>{recording ? t("stopSend") : t("recordVideo")}</button>}
            <button type="button" aria-pressed={live} disabled={!live && locked} onClick={() => setLive(!live)}>
                {live ? t("autoPause") : t("liveFeed")}
            </button>
        </div>
    </section>;
}
