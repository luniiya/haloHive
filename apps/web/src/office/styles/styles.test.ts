import { describe, expect, it } from "vitest";

import { nightRgb } from "./night";
import { colorizePixel } from "./pixelAgents";
import { OFFICE_STYLES, officeStyle } from "./index";

describe("office styles", () => {
    it("every style has light and dark tokens with the same keys", () => {
        for (const s of OFFICE_STYLES) expect(Object.keys(s.tokens.dark).sort()).toEqual(Object.keys(s.tokens.light).sort());
    });

    it("falls back to the first style for unknown ids", () => {
        expect(officeStyle("nope").id).toBe("pastel");
        expect(officeStyle("pixel-agents").id).toBe("pixel-agents");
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
