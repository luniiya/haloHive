import { describe, expect, it } from "vitest";

import { FLOOR_WORK, standsOn, WALL, type Layout, type Tile } from "./officeModel";
import { standsUp } from "./roomPaint";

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

describe("standsOn", () => {
    const treadmill = { id: "t", kind: "treadmill" as const, col: 2, row: 3, chair: null };

    it("covers the item's tiles and nothing behind or in front", () => {
        expect(standsOn(treadmill, { x: 2.9, y: 3.5 })).toBe(true);
        expect(standsOn(treadmill, { x: 2.9, y: 2.5 })).toBe(false);
        expect(standsOn(treadmill, { x: 2.9, y: 4.5 })).toBe(false);
    });
});
