import { expect, it } from "vitest";
import { clipFile, frameSize, recordingType } from "./videoStreamModel";
import { MAX_ATTACHMENT_BYTES } from "./attachmentsModel";

it("negotiates an available recorder or leaves snapshots only", () => {
    expect(recordingType(() => true)).toContain("video/webm");
    expect(recordingType(m => m === "video/mp4")).toBe("video/mp4");
    expect(recordingType(() => false)).toBeUndefined();
});

it("preserves portrait and landscape aspect ratios without upscaling", () => {
    expect(frameSize(1920, 1080)).toEqual({ width: 960, height: 540 });
    expect(frameSize(1080, 1920)).toEqual({ width: 540, height: 960 });
    expect(frameSize(320, 240)).toEqual({ width: 320, height: 240 });
    expect(() => frameSize(0, 0)).toThrow();
});

it.each(["mp4", "webm"])("builds a matching %s clip from chunks and strips codec parameters", async ext => {
    const file = clipFile([new Blob(["a"]), new Blob(["b"])], "video/" + ext + ";codecs=test");
    expect(file?.type).toBe("video/" + ext);
    expect(file?.name.endsWith("." + ext)).toBe(true);
    expect(await file?.text()).toBe("ab");
});

it("rejects empty, unsupported and oversized clips", () => {
    expect(clipFile([], "video/mp4")).toBeNull();
    expect(clipFile([new Blob(["a"])], "audio/webm")).toBeNull();
    const chunk = new Blob([new Uint8Array(1024 * 1024)]);
    expect(clipFile(Array(MAX_ATTACHMENT_BYTES / chunk.size + 1).fill(chunk), "video/webm")).toBeNull();
});
