/**
 * Images a tool showed the agent (a Read of a picture, a browser screenshot, ...). The CLI saves
 * each one into the session folder and lists it in the message meta (`session_media.v1`), tied to
 * the tool call; the transcript shows them under that call.
 */
export type ToolImage = { path: string; name: string; mimeType: string; width?: number; height?: number };

type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => typeof v === "object" && v !== null && !Array.isArray(v);

/** The images in a message's meta, each with the tool call it came from. */
export function readToolMedia(meta: unknown): { toolCallId: string; image: ToolImage }[] {
    if (!isRec(meta)) return [];
    const out: { toolCallId: string; image: ToolImage }[] = [];
    // the CLI uses `halohiveMedia` when `halohive` already holds something else
    for (const env of [meta.halohive, meta.halohiveMedia]) {
        if (!isRec(env) || env.kind !== "session_media.v1" || !isRec(env.payload) || !Array.isArray(env.payload.media)) continue;
        for (const m of env.payload.media) {
            if (!isRec(m) || m.mediaKind !== "image" || typeof m.path !== "string" || !isRec(m.origin)) continue;
            const callId = m.origin.toolCallId;
            if (typeof callId !== "string") continue;
            out.push({
                toolCallId: callId,
                image: {
                    path: m.path,
                    name: typeof m.name === "string" ? m.name : m.path.split("/").pop() ?? "image",
                    mimeType: typeof m.mimeType === "string" ? m.mimeType : "image/png",
                    ...(typeof m.width === "number" ? { width: m.width } : {}),
                    ...(typeof m.height === "number" ? { height: m.height } : {}),
                },
            });
        }
    }
    return out;
}

/** Where an image lives on the machine: media paths are relative to the session folder. */
export function toolImageFilePath(root: string, path: string): string {
    if (path.startsWith("/") || !root) return path;
    return `${root.replace(/\/+$/, "")}/${path.replace(/^\.\//, "")}`;
}

const READ_TOOLS = new Set(["read", "read_file", "readfile", "read-file", "view_file", "viewfile", "view_image"]);
const IMAGE_MIME: Record<string, string> = {
    png: "image/png",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    webp: "image/webp",
    gif: "image/gif",
    bmp: "image/bmp",
    svg: "image/svg+xml",
    avif: "image/avif",
};

/** Fallback when a provider's read-file tool views an image without emitting `session_media.v1`. */
export function toolImageFromReadInput(name: string, input: unknown): ToolImage | null {
    if (!READ_TOOLS.has(name.trim().toLowerCase()) || !isRec(input)) return null;
    const raw = input.file_path ?? input.filePath ?? input.path ?? input.Path ?? input.AbsolutePath ?? input.absolute_path ?? input.target_file;
    if (typeof raw !== "string" || !raw.trim()) return null;
    const path = raw.trim();
    const ext = path.split(".").pop()?.toLowerCase() ?? "";
    const mimeType = IMAGE_MIME[ext];
    if (!mimeType) return null;
    return { path, name: path.split("/").pop() ?? "image", mimeType };
}
