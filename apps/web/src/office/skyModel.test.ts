import { describe, expect, it } from "vitest";

import { localHours, mixHex, skyAt } from "./skyModel";

describe("mixHex", () => {
    it("blends two colors", () => {
        expect(mixHex("#000000", "#ffffff", 0)).toBe("#000000");
        expect(mixHex("#000000", "#ffffff", 1)).toBe("#ffffff");
        expect(mixHex("#000000", "#ff8000", 0.5)).toBe("#804000");
    });
});

describe("skyAt", () => {
    it("is dark with a moon at midnight and bright with a high sun at noon", () => {
        const night = skyAt(0, "pixel");
        expect(night.night).toBe(1);
        expect(night.sun).toBeNull();
        expect(night.moon).not.toBeNull();
        const noon = skyAt(12.75, "pixel");
        expect(noon.night).toBe(0);
        expect(noon.moon).toBeNull();
        expect(noon.sun!.y).toBeLessThan(0.15);
        expect(noon.sky[0]).toBe("#4ea8de");
    });

    it("moves the sun left to right through the day", () => {
        expect(skyAt(7, "pixel").sun!.x).toBeLessThan(skyAt(12, "pixel").sun!.x);
        expect(skyAt(12, "pixel").sun!.x).toBeLessThan(skyAt(18, "pixel").sun!.x);
    });

    it("blends between keyframes, so sunset sits between day and night", () => {
        const dusk = skyAt(20, "pastel");
        expect(dusk.night).toBeGreaterThan(0);
        expect(dusk.night).toBeLessThan(1);
        expect(dusk.sky[0]).not.toBe(skyAt(12, "pastel").sky[0]);
        expect(dusk.sky[0]).not.toBe(skyAt(0, "pastel").sky[0]);
    });

    it("wraps hours outside 0..24", () => {
        expect(skyAt(25, "pixel")).toEqual(skyAt(1, "pixel"));
        expect(skyAt(-1, "pixel")).toEqual(skyAt(23, "pixel"));
    });
});

describe("localHours", () => {
    it("turns a time into fractional hours", () => {
        expect(localHours(new Date(2026, 0, 1, 14, 30))).toBe(14.5);
    });
});
