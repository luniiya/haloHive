import { describe, expect, it } from "vitest";

import { attachmentsBlock, chunkAad, concatBytes, formatBytes, messageWithFiles, readDisplayText, readFileChips } from "./attachmentsModel";

const file = { name: "a.pdf", path: ".halohive/uploads/x/a.pdf", mimeType: "application/pdf", sizeBytes: 2048, sha256: "h" };

describe("messageWithFiles", () => {
    it("lists the files for the agent and keeps the typed text for display", () => {
        const { text, meta } = messageWithFiles("read this", [file]);
        expect(text).toBe(`read this\n\n${attachmentsBlock([file])}`);
        expect(text).toContain("- .halohive/uploads/x/a.pdf (a.pdf, application/pdf, 2048 bytes)");
        expect(meta.displayText).toBe("read this");
        expect(readFileChips(meta)).toEqual([{ name: "a.pdf", sizeBytes: 2048 }]);
    });

    it("sends files alone, and leaves a plain message untouched", () => {
        expect(messageWithFiles("", [file]).text.startsWith("Attachments:")).toBe(true);
        expect(messageWithFiles("hi", [])).toEqual({ text: "hi", meta: {} });
    });
});

describe("readers", () => {
    it("fall back when meta has nothing", () => {
        expect(readFileChips(undefined)).toEqual([]);
        expect(readFileChips({ halohive: { kind: "other" } })).toEqual([]);
        expect(readDisplayText("raw", {})).toBe("raw");
        expect(readDisplayText("raw", { displayText: "" })).toBe("");
    });
});

describe("bytes", () => {
    it("formats sizes, frames chunks and binds the aad", () => {
        expect(formatBytes(512)).toBe("512 B");
        expect(formatBytes(2048)).toBe("2 KB");
        expect(formatBytes(3 * 1024 * 1024)).toBe("3.0 MB");
        expect([...concatBytes(Uint8Array.of(0), Uint8Array.of(1, 2))]).toEqual([0, 1, 2]);
        expect(new TextDecoder().decode(chunkAad("u1", 3))).toBe("0:u1:3");
    });
});

it.each(["WAV", "mp3", "m4a", "aac", "ogg", "opus", "flac"])("keeps the finalized upload path for %s playback", ext => {
    const name = "note." + ext;
    const path = "/repo/.halohive/uploads/id/prefix-" + name;
    const { meta, text } = messageWithFiles("Voice message", [{ ...file, name, path }]);
    expect(text).toContain("[attachments]\n- " + path);
    expect(readFileChips(meta)[0]?.audio).toEqual({ name, path, mimeType: expect.stringMatching(/^audio\//) });
});

it("does not auto-read files outside uploads", () => {
    const { meta } = messageWithFiles("", [{ ...file, name: "note.wav", path: ".halohive/uploads/../../secret" }]);
    expect(readFileChips(meta)[0]?.audio).toBeUndefined();
});

it.each(["mp4", "webm"])("keeps %s video metadata and restricts playback to matching upload paths", ext => {
    const name = "clip." + ext;
    const path = ".halohive/uploads/id/" + name;
    const mimeType = "video/" + ext;
    const chip = (location: string, type: string) => readFileChips(messageWithFiles("", [
        { ...file, name, path: location, mimeType: type },
    ]).meta)[0];
    expect(chip(path, mimeType + ";codecs=test")?.video).toEqual({ name, path, mimeType });
    expect(chip(path, "audio/webm")?.video).toBeUndefined();
    expect(chip(path + ".txt", mimeType)?.video).toBeUndefined();
    expect(chip(".halohive/uploads/../" + name, mimeType)?.video).toBeUndefined();
});
