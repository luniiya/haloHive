import { describe, expect, it } from "vitest";

import { nightRgb } from "./night";
import { colorizePixel, PIXEL_AGENTS_TOKENS } from "./pixelAgents";
import { PASTEL_TOKENS } from "./pastel";

describe("office styles", () => {
    it("every style has light and dark tokens with the same keys", () => {
        for (const s of [PASTEL_TOKENS, PIXEL_AGENTS_TOKENS]) expect(Object.keys(s.dark).sort()).toEqual(Object.keys(s.light).sort());
    });

    it("colorizes like pixel-agents: gray in, hue and lightness out", () => {
        expect(colorizePixel(128, 128, 128, { h: 0, s: 0, b: 0, c: 0 })).toEqual([128, 128, 128]);
        expect(colorizePixel(255, 255, 255, { h: 0, s: 100, b: -100, c: 0 })).toEqual([255, 0, 0]);
        expect(colorizePixel(0, 0, 0, { h: 200, s: 50, b: 0, c: -100 })[2]).toBeGreaterThan(150);
    });

    it("keeps pale day colors apart after dark", () => {
        const [wall] = nightRgb(255, 255, 255);
        const [floor] = nightRgb(230, 230, 230);
        expect(wall - floor).toBeGreaterThan((255 - 230) / 2);
        expect(wall).toBeLessThan(180);
    });
});
