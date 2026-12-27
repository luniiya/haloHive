import { describe, expect, it } from "vitest";

import { readToolMedia, toolImageFilePath, toolImageFromReadInput } from "./mediaModel";

const item = (over: Record<string, unknown> = {}) => ({
    id: "m1",
    role: "output",
    category: "tool-artifact",
    mediaKind: "image",
    mimeType: "image/png",
    name: "image.png",
    path: ".halohive/uploads/artifacts/a/m1-image.png",
    sizeBytes: 10,
    width: 900,
    height: 330,
    origin: { source: "tool-output", toolCallId: "toolu_1" },
    ...over,
});
const env = (media: unknown[]) => ({ kind: "session_media.v1", payload: { media, unavailable: [] } });

describe("readToolMedia", () => {
    it("reads images tied to tool calls", () => {
        expect(readToolMedia({ halohive: env([item()]) })).toEqual([
            {
                toolCallId: "toolu_1",
                image: { path: ".halohive/uploads/artifacts/a/m1-image.png", name: "image.png", mimeType: "image/png", width: 900, height: 330 },
            },
        ]);
    });

    it("also reads the fallback key", () => {
        expect(readToolMedia({ halohive: { kind: "attachments.v1" }, halohiveMedia: env([item()]) })).toHaveLength(1);
    });

    it("skips media without a tool call and other metas", () => {
        expect(readToolMedia({ halohive: env([item({ origin: { source: "user-upload" } })]) })).toEqual([]);
        expect(readToolMedia({ halohive: { kind: "attachments.v1", payload: {} } })).toEqual([]);
        expect(readToolMedia(undefined)).toEqual([]);
    });
});

describe("toolImageFilePath", () => {
    it("puts relative media paths under the session folder and keeps absolute ones", () => {
        expect(toolImageFilePath("/home/a/proj/", ".halohive/uploads/x.png")).toBe("/home/a/proj/.halohive/uploads/x.png");
        expect(toolImageFilePath("/home/a/proj", "./shot.png")).toBe("/home/a/proj/shot.png");
        expect(toolImageFilePath("/home/a/proj", "/tmp/shot.png")).toBe("/tmp/shot.png");
    });
});

describe("toolImageFromReadInput", () => {
    it("extracts image paths from read-file tool inputs", () => {
        expect(toolImageFromReadInput("read_file", { Path: "/proj/shot.png" })).toEqual({
            path: "/proj/shot.png",
            name: "shot.png",
            mimeType: "image/png",
        });
        expect(toolImageFromReadInput("Read", { file_path: "assets/hero.webp" })).toEqual({
            path: "assets/hero.webp",
            name: "hero.webp",
            mimeType: "image/webp",
        });
        expect(toolImageFromReadInput("view_image", { path: "/tmp/shot.jpg" })).toEqual({
            path: "/tmp/shot.jpg", name: "shot.jpg", mimeType: "image/jpeg",
        });
    });

    it("ignores non-read tools and non-image files", () => {
        expect(toolImageFromReadInput("Bash", { path: "shot.png" })).toBeNull();
        expect(toolImageFromReadInput("Read", { file_path: "src/index.ts" })).toBeNull();
        expect(toolImageFromReadInput("Read", null)).toBeNull();
    });
});
