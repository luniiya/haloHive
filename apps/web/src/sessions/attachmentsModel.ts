/**
 * Files sent with a message. They are uploaded to the agent's machine first (into the session
 * folder, `.halohive/uploads`, kept out of git), then the message lists their paths so the agent
 * opens them, and carries them in meta so the transcript can show them as chips.
 */
export type UploadedFile = { name: string; path: string; mimeType?: string; sizeBytes: number; sha256?: string };
export type MediaAttachment = { name: string; path: string; mimeType: string };
export type FileChip = { name: string; sizeBytes: number; audio?: MediaAttachment; video?: MediaAttachment };

const audioTypes: Record<string, string> = {
    wav: "audio/wav", mp3: "audio/mpeg", m4a: "audio/mp4", aac: "audio/aac",
    ogg: "audio/ogg", opus: "audio/ogg; codecs=opus", flac: "audio/flac",
};

export const MAX_ATTACHMENT_BYTES = 25 * 1024 * 1024;

export const UPLOAD_INIT_REQUEST = {
    t: "session_attachment_upload_v1",
    uploadLocation: "workspace",
    workspaceRelativeDir: ".halohive/uploads",
    vcsIgnoreStrategy: "git_info_exclude",
    vcsIgnoreWritesEnabled: true,
} as const;

/** The block the agent reads; same wording as the old client so agents see one format. */
export function attachmentsBlock(files: readonly UploadedFile[]): string {
    const lines = [
        "Attachments: open and analyze these files before answering. Relative paths are relative to the session working directory, not your home directory.",
        "[attachments]",
        ...files.map((f) => `- ${f.path} (${f.name}, ${f.mimeType || "unknown"}, ${f.sizeBytes} bytes)`),
        "[/attachments]",
    ];
    return lines.join("\n");
}

/** Text and meta of a message with files. `displayText` keeps the bubble to what the user typed. */
export function messageWithFiles(text: string, files: readonly UploadedFile[]): { text: string; meta: Record<string, unknown> } {
    if (files.length === 0) return { text, meta: {} };
    const block = attachmentsBlock(files);
    return {
        text: text ? `${text}\n\n${block}` : block,
        meta: {
            displayText: text,
            halohive: { kind: "attachments.v1", payload: { attachments: files.map((f) => ({ ...f })) } },
        },
    };
}

/** The files a message carries, read back from its meta. */
export function readFileChips(meta: unknown): FileChip[] {
    if (!meta || typeof meta !== "object") return [];
    const h = (meta as { halohive?: { kind?: unknown; payload?: { attachments?: unknown } } }).halohive;
    if (h?.kind !== "attachments.v1" || !Array.isArray(h.payload?.attachments)) return [];
    return h.payload.attachments.flatMap((a: unknown) => {
        const r = a as Partial<UploadedFile>;
        if (typeof r?.name !== "string") return [];
        const chip: FileChip = { name: r.name, sizeBytes: typeof r.sizeBytes === "number" ? r.sizeBytes : 0 };
        const ext = /\.([a-z0-9]+)$/i.exec(r.name)?.[1]?.toLowerCase();
        const mimeType = ext && Object.hasOwn(audioTypes, ext) && audioTypes[ext];
        const videoType = ext === "mp4" || ext === "webm" ? "video/" + ext : null;
        if (typeof r.path === "string" && /(?:^|\/)\.halohive\/uploads\//.test(r.path)
            && !r.path.includes("\\") && !r.path.split("/").includes("..")) {
            if (videoType && (typeof r.mimeType !== "string" || r.mimeType === "application/octet-stream" || r.mimeType.split(";")[0]?.toLowerCase() === videoType)
                && r.path.toLowerCase().endsWith("." + ext)) {
                chip.video = { name: r.name, path: r.path, mimeType: videoType };
            }
            if (mimeType) chip.audio = { name: r.name, path: r.path, mimeType };
        }
        return [chip];
    });
}

/** What the bubble shows: the typed text when the message says so, else the raw text. */
export function readDisplayText(text: string, meta: unknown): string {
    const d = meta && typeof meta === "object" ? (meta as { displayText?: unknown }).displayText : undefined;
    return typeof d === "string" ? d : text;
}

export function formatBytes(n: number): string {
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
    return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

/** The authenticated-data label each encrypted chunk is bound to. */
export const chunkAad = (uploadId: string, index: number) => new TextEncoder().encode(`0:${uploadId}:${index}`);

/** Joins byte arrays: used to frame `[version][nonce][ciphertext]` and the key envelope. */
export function concatBytes(...parts: Uint8Array[]): Uint8Array {
    const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
    let at = 0;
    for (const p of parts) {
        out.set(p, at);
        at += p.length;
    }
    return out;
}
