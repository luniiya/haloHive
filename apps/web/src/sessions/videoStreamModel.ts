import { MAX_ATTACHMENT_BYTES } from "./attachmentsModel";

export const FEED_INTERVAL = 5000;

export function recordingType(supported: (mime: string) => boolean) {
    return ["video/webm;codecs=vp8,opus", "video/webm", "video/mp4"].find(supported);
}

export function clipFile(parts: Blob[], mime: string) {
    const type = mime.split(";")[0]?.trim().toLowerCase();
    if (type !== "video/webm" && type !== "video/mp4") return null;
    const file = new File(parts, `clip-${Date.now()}.${type.slice(6)}`, { type });
    return file.size && file.size <= MAX_ATTACHMENT_BYTES ? file : null;
}

export function frameSize(width: number, height: number) {
    if (!width || !height) throw new Error("No camera frame");
    const scale = Math.min(1, 960 / Math.max(width, height));
    return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

export async function captureFrame(video: HTMLVideoElement) {
    const canvas = Object.assign(document.createElement("canvas"), frameSize(video.videoWidth, video.videoHeight));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas unavailable");
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/jpeg", 0.78));
    if (!blob?.size) throw new Error("Empty frame");
    return new File([blob], `snap-${Date.now()}.jpg`, { type: blob.type });
}
