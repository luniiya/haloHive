import { describe, expect, it } from "vitest";

import { FLOOR_WORK, GLASS_WALL, standsOn, VOID, WALL, type Layout, type Tile } from "./officeModel";
import { paintTiles, standsUp } from "./roomPaint";
import type { StyleKit } from "./styles/types";

const W = WALL;
const F = FLOOR_WORK;
// the outer top wall, floor, an inner wall that stops short, floor
const tiles: Tile[] = [W, W, W, F, F, F, W, W, F, F, F, F];
const layout: Layout = { cols: 3, rows: 4, tiles, items: [] };

describe("standsUp", () => {
    it("is any wall with floor behind it, whatever is in front", () => {
        expect(standsUp(layout, 0, 2)).toBe(true);
        expect(standsUp(layout, 0, 0)).toBe(false);
        expect(standsUp(layout, 2, 2)).toBe(false);
        // the front edge of the room, and every row of a thick wall
        const thick: Layout = { cols: 1, rows: 3, tiles: [F, W, W], items: [] };
        expect([1, 2].map((r) => standsUp(thick, 0, r))).toEqual([true, true]);
    });
});

describe("a back wall one tile deep", () => {
    const V = VOID;
    /** Topmost pixel painted per column, with a kit whose corners are `corner` px tall. */
    const rooflines = (tiles: Tile[], corner: number) => {
        const tops = new Map<number, number>();
        const g = { drawImage: (_: unknown, x: number, y: number) => tops.set(x / 16, Math.min(y, tops.get(x / 16) ?? Infinity)) };
        const art = (mask: number, face: boolean) => ({ img: {}, w: 16, h: face ? 32 : mask & 4 ? corner : 16 });
        const top = () => ({ img: {}, w: 16, h: 16 });
        const kit = { floor: top, wall: art, glassWall: (_: number, face: boolean) => (face ? art(0, true) : top()) };
        paintTiles(g as unknown as CanvasRenderingContext2D, { cols: 4, rows: tiles.length / 4, tiles, items: [] }, kit as unknown as StyleKit);
        return [0, 1, 2, 3].map((c) => tops.get(c));
    };

    it.each([16, 32])("has a flat roofline, corners included (corner art %i px tall)", (corner) => {
        for (const w of [W, GLASS_WALL]) expect(rooflines([V, V, V, V, w, w, w, w, W, F, F, W, W, W, W, W], corner)).toEqual([0, 0, 0, 0]);
        // the wall goes on past the room, with nothing in front of it
        expect(rooflines([V, V, V, V, W, W, W, W, W, F, W, V, W, W, W, V], corner)).toEqual([0, 0, 0, 0]);
    });
});

describe("standsOn", () => {
    const treadmill = { id: "t", kind: "treadmill" as const, col: 2, row: 3, chair: null };

    it("covers the item's tiles and nothing behind or in front", () => {
        expect(standsOn(treadmill, { x: 2.9, y: 3.5 })).toBe(true);
        expect(standsOn(treadmill, { x: 2.9, y: 2.5 })).toBe(false);
        expect(standsOn(treadmill, { x: 2.9, y: 4.5 })).toBe(false);
    });
});
