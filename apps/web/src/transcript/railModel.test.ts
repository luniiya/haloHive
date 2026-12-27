import { describe, expect, it } from "vitest";

import { activeTurn, dragScroll, fisheye, lensMarks, nearestMark, previewText, railPositions, railTurns, viewportBand } from "./railModel";
import type { TranscriptItem } from "./transcriptModel";

const user = (key: string, text: string): TranscriptItem => ({ kind: "user", key, seq: 0, text });
const reply = (key: string, text: string): TranscriptItem => ({ kind: "text", key, seq: 0, text });

describe("railTurns", () => {
    it("pairs each message you sent with the first answer after it", () => {
        const items = [reply("a0", "hello"), user("u1", "fix it"), { kind: "tool", key: "t", seq: 0, callId: "c", name: "Bash", input: {}, result: null } as TranscriptItem, reply("a1", "Done."), reply("a2", "More."), user("u2", "thanks")];
        expect(railTurns(items)).toEqual([
            { key: "u1", text: "fix it", reply: "Done." },
            { key: "u2", text: "thanks", reply: "" },
        ]);
    });
});

describe("previewText", () => {
    it("flattens markdown and cuts long text", () => {
        expect(previewText("**Fix** the `spam`\n\n- now")).toBe("Fix the spam - now");
        expect(previewText("abcdefghij", 5)).toBe("abcd…");
        expect(previewText("see ```\ncode\n``` here")).toBe("see here");
    });
});

describe("activeTurn", () => {
    it("is the last message that starts above the reading line", () => {
        expect(activeTurn([0, 500, 1200], 0, 600)).toBe(0);
        expect(activeTurn([0, 500, 1200], 450, 600)).toBe(1);
        expect(activeTurn([0, 500, 1200], 2000, 600)).toBe(2);
        expect(activeTurn([], 0, 600)).toBe(-1);
    });

    it("is the last message once scrolled to the bottom", () => {
        expect(activeTurn([0, 500, 1200, 1300], 800, 600, 1400)).toBe(3);
        expect(activeTurn([0, 500, 1200, 1300], 700, 600, 1400)).toBe(1);
    });
});

describe("railPositions", () => {
    it("places each message by where it sits in the transcript", () => {
        expect(railPositions([0, 500, null, 1000], 2000)).toEqual([0, 0.25, null, 0.5]);
        expect(railPositions([10], 0)).toEqual([null]);
    });
});

describe("viewportBand", () => {
    it("covers the part on screen", () => {
        expect(viewportBand(500, 500, 2000)).toEqual({ top: 0.25, height: 0.25 });
        expect(viewportBand(0, 800, 600)).toEqual({ top: 0, height: 1 });
        expect(viewportBand(1800, 500, 2000).top).toBe(0.75);
    });
});

describe("fisheye", () => {
    it("pushes marks near the pointer apart, keeps order and leaves far ones alone", () => {
        const ys = [0, 96, 100, 104, 300];
        const out = fisheye(ys, 100, 90, 3);
        expect(out[0]).toBe(0);
        expect(out[4]).toBe(300);
        expect(out[2]).toBe(100);
        expect(out[3]! - out[2]!).toBeGreaterThan(10);
        expect([...out].sort((a, b) => a - b)).toEqual(out);
        expect(fisheye(ys, null)).toBe(ys);
    });

    it("does not jump at the edge of the lens", () => {
        expect(fisheye([189.9], 100, 90, 3)[0]).toBeCloseTo(189.9, 0);
    });
});

describe("nearestMark", () => {
    it("picks the closest mark, skipping unplaced ones", () => {
        expect(nearestMark([10, null, 50, 90], 60)).toBe(2);
        expect(nearestMark([null], 0)).toBe(-1);
    });
});

describe("dragScroll", () => {
    it("moves the transcript by the dragged share and stays in bounds", () => {
        expect(dragScroll(0, 100, 400, 4000, 800)).toBe(1000);
        expect(dragScroll(0, -50, 400, 4000, 800)).toBe(0);
        expect(dragScroll(3000, 400, 400, 4000, 800)).toBe(3200);
    });
});

describe("lensMarks", () => {
    it("spreads the placed marks and keeps unplaced ones empty", () => {
        const out = lensMarks([0, null, 100, 104], 100);
        expect(out[1]).toBeNull();
        expect(out[0]).toBe(0);
        expect(out[3]! - out[2]!).toBeGreaterThan(10);
    });
});
