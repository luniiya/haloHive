import { describe, expect, it } from "vitest";
import { lightsOf, litTiles } from "./lightsModel";
import { FLOOR_WORK, WALL, type Layout } from "./officeModel";

const l: Layout = {
    cols: 10,
    rows: 6,
    tiles: [],
    items: [
        { id: "d", kind: "desk", col: 1, row: 1, chair: null },
        { id: "l", kind: "lamp", col: 5, row: 2, chair: null },
        { id: "c", kind: "centerpiece", col: 6, row: 2, chair: null },
    ],
};

describe("office lights", () => {
    it("lights a desk screen only with somebody at it", () => {
        expect(lightsOf(l, new Map(), "none")).toHaveLength(1);
        expect(lightsOf(l, new Map([["d", "working"]]), "none")).toHaveLength(2);
    });

    it("keeps the CEO desk's underglow on, stronger with somebody at it", () => {
        const room: Layout = { ...l, items: [{ id: "ceo", kind: "ceo_desk", col: 1, row: 1, chair: "throne" }] };
        const [idle] = lightsOf(room, new Map(), "none");
        const [used] = lightsOf(room, new Map([["ceo", "working"]]), "none");
        expect(used!.strength).toBeGreaterThan(idle!.strength);
    });

    it("lets the tree and the pumpkin glow", () => {
        expect(lightsOf(l, new Map(), "xmas")).toHaveLength(2);
        expect(lightsOf(l, new Map(), "halloween")).toHaveLength(2);
    });

    it("does not shine through walls", () => {
        // floor, a wall, floor
        const room: Layout = { cols: 5, rows: 1, tiles: [FLOOR_WORK, FLOOR_WORK, WALL, FLOOR_WORK, FLOOR_WORK], items: [{ id: "l", kind: "lamp", col: 1, row: 0, chair: null }] };
        const [lamp] = lightsOf(room, new Map(), "none");
        expect(litTiles(room, lamp!).map((tile) => tile.col)).toEqual([0, 1]);
    });
});
