import { describe, expect, it } from "vitest";

import { bubbleTokens, lightingOf, nightHex, paletteFor, tintPixels } from "./paletteModel";

describe("office palettes", () => {
    it("dims day colors for the night unless the pack picks them", () => {
        const pack = { palette: { wall: "#ffffff", floor: "#c0a080", ink: "#111111", lighting: "#ffcc0010" }, nightPalette: { floor: "#010203" } };
        expect(paletteFor(pack, "light")).toBe(pack.palette);
        expect(paletteFor(pack, "dark")).toEqual({ wall: nightHex("#ffffff"), floor: "#010203", ink: "#111111", lighting: "#ffcc0010" });
        expect(nightHex("#ffffff")).toMatch(/^#[0-9a-f]{6}$/);
        expect(nightHex("#ffffff")).not.toBe("#ffffff");
        expect(paletteFor({}, "dark")).toEqual({});
    });

    it("gives lighting a gentle strength when it has none", () => {
        expect(lightingOf({ lighting: "#ffcc00" })).toBe("#ffcc001f");
        expect(lightingOf({ lighting: "#ffcc0080" })).toBe("#ffcc0080");
        expect(lightingOf({})).toBeNull();
    });

    it("turns only bubble colors into tokens", () => {
        expect(bubbleTokens({ ink: "#111111", wall: "#222222" })).toEqual({ ink: "#111111" });
    });

    it("re-inks a texture around the color and leaves glass and other rows alone", () => {
        const px = (...v: number[][]) => new Uint8ClampedArray(v.flat());
        const data = px([100, 100, 100, 255], [50, 50, 50, 255], [150, 150, 150, 255], [9, 9, 9, 128], [7, 7, 7, 255], [7, 7, 7, 255]);
        tintPixels(data, 2, 0, 2, "#ff0000");
        expect([...data.slice(0, 4)]).toEqual([255, 0, 0, 255]);
        expect([...data.slice(4, 8)]).toEqual([128, 0, 0, 255]);
        expect(data[9]).toBeGreaterThan(0);
        expect([...data.slice(12, 16)]).toEqual([9, 9, 9, 128]);
        expect([...data.slice(16)]).toEqual([7, 7, 7, 255, 7, 7, 7, 255]);
    });

    it("copes with rows that are all glass, black or white", () => {
        const clear = new Uint8ClampedArray([1, 2, 3, 0]);
        tintPixels(clear, 1, 0, 1, "#ffffff");
        expect([...clear]).toEqual([1, 2, 3, 0]);
        for (const v of [0, 255]) {
            const flat = new Uint8ClampedArray([v, v, v, 255]);
            tintPixels(flat, 1, 0, 1, "#336699");
            expect(flat[3]).toBe(255);
        }
        const white = new Uint8ClampedArray([255, 255, 255, 255]);
        tintPixels(white, 1, 0, 1, "#336699");
        expect([...white]).toEqual([0x33, 0x66, 0x99, 255]);
    });
});
