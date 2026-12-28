import { describe, expect, it } from "vitest";
import { drawAuras, drawLights, isAuraLamp, lightsOf, litTiles, litWalls } from "./lightsModel";
import { FLOOR_WORK, GLASS_WALL, WALL, type ItemKind, type Layout } from "./officeModel";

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
        expect(litTiles(room, lamp!).map((tile) => tile.col).sort()).toEqual([0, 1]);
    });
});

describe("a pool of light at a doorway", () => {
    // a room under a wide doorway, the lamp tucked in behind the wall stub on its left
    const map = ["#########", "#.......#", "##...####", "##...####", "#...#...#", "#...#...#", "#...#...#", "#########"];
    const room: Layout = { cols: 9, rows: 8, tiles: map.flatMap((row) => [...row].map((c) => (c === "#" ? WALL : FLOOR_WORK))), items: [{ id: "j", kind: "jellyfish_lamp", col: 1, row: 4 }] };
    const light = lightsOf(room, new Map(), "none")[0]!;
    const lit = new Set(litTiles(room, light).map((t) => `${t.col},${t.row}`));

    it("washes over the doorway tiles the stub hides from the lamp", () => {
        for (const tile of ["2,2", "2,3", "3,2", "3,3"]) expect(lit).toContain(tile);
    });

    it("never stops at the side of a tile: next to lit floor there is lit floor, a wall or the end of the pool", () => {
        for (const key of lit) {
            const [col, row] = key.split(",").map(Number) as [number, number];
            for (const [c, r] of [[col + 1, row], [col - 1, row], [col, row + 1], [col, row - 1]] as const) {
                if (lit.has(`${c},${r}`) || room.tiles[r * room.cols + c] !== FLOOR_WORK) continue;
                const dx = Math.max(0, c * 16 - light.x, light.x - (c + 1) * 16);
                const dy = Math.max(0, r * 16 - light.y, light.y - (r + 1) * 16) / 0.82;
                expect(Math.hypot(dx, dy)).toBeGreaterThan(light.r);
            }
        }
    });

    it("stays out of the room next door, but shines through a pane", () => {
        expect([...lit].filter((key) => Number(key.split(",")[0]) > 4 && Number(key.split(",")[1]) > 3)).toEqual([]);
        const glazed = { ...room, tiles: room.tiles.with(5 * 9 + 4, GLASS_WALL) };
        expect(litTiles(glazed, light)).toContainEqual({ col: 5, row: 5 });
    });
});

describe("aura lamps", () => {
    const room = (kind: ItemKind): Layout => ({ cols: 11, rows: 9, tiles: Array.from({ length: 99 }, (_, i) => (i < 22 ? WALL : FLOOR_WORK)), items: [{ id: "a", kind, col: 5, row: 4 }] });
    const auraOf = (kind: ItemKind, tick = 0) => lightsOf(room(kind), new Map(), "none", tick)[0]!;
    const has = (kind: ItemKind, rgb: string) => auraOf(kind).aura!.some((ring) => ring.rgb === rgb);
    /** Records the blend mode of every light laid down. */
    const recorder = () => {
        const blends: string[] = [];
        const g = { globalCompositeOperation: "", fillStyle: "", save() {}, restore() {}, beginPath() {}, rect() {}, clip() {}, fillRect() { blends.push(this.globalCompositeOperation); } };
        return { g: g as unknown as CanvasRenderingContext2D, blends };
    };

    it.each(["plasma_orb", "sunset_lamp", "crystal_obelisk", "neon_pillar", "jellyfish_lamp"] as const)("casts a big animated aura from %s", (kind) => {
        expect(isAuraLamp(kind)).toBe(true);
        const lamp = lightsOf(room("lamp"), new Map(), "none")[0]!;
        for (let tick = 0; tick < 80; tick++) {
            const light = auraOf(kind, tick);
            expect(light.r).toBeGreaterThan(lamp.r);
            for (const ring of light.aura!) {
                expect(ring.share).toBeGreaterThan(0);
                expect(ring.share).toBeLessThanOrEqual(1);
                expect(ring.strength).toBeGreaterThan(0);
                expect(ring.strength).toBeLessThan(0.2);
                expect(ring.rgb).toMatch(/^\d{1,3}, \d{1,3}, \d{1,3}$/);
            }
        }
        expect(auraOf(kind, 3).aura).not.toEqual(auraOf(kind, 0).aura);
        expect(auraOf(kind, 3)).toEqual(auraOf(kind, 3));
    });

    it("mixes each lamp's own colours", () => {
        expect(has("plasma_orb", "150, 60, 255") && has("plasma_orb", "40, 200, 255")).toBe(true);
        expect(has("jellyfish_lamp", "30, 225, 195")).toBe(true);
        // the sunset runs from magenta at the rim to gold in the middle: ever more green in the light
        const green = auraOf("sunset_lamp").aura!.map((ring) => Number(ring.rgb.split(", ")[1]));
        expect(green).toEqual([...green].sort((a, b) => a - b));
        // the pillar keeps magenta on its left and cyan on its right
        for (let tick = 0; tick < 32; tick++)
            for (const ring of auraOf("neon_pillar", tick).aura!) {
                const [red] = ring.rgb.split(", ").map(Number);
                expect(red! > 145).toBe(ring.dx! < 0);
            }
    });

    it("leaves the ordinary lamps as they were", () => {
        for (const kind of ["lamp", "lavaLamp", "mushroomLamp", "moonLamp", "lantern", "starLamp"] as const) {
            expect(isAuraLamp(kind)).toBe(false);
            expect(auraOf(kind, 0)).toEqual(auraOf(kind, 5));
            expect(auraOf(kind).aura).toBeUndefined();
        }
    });

    it("climbs the wall behind, but not glass", () => {
        const l = room("sunset_lamp");
        const lit = [{ col: 5, row: 2 }, { col: 5, row: 3 }];
        expect(litWalls(l, lit)).toEqual([{ col: 5, row: 1 }, { col: 5, row: 0 }]);
        l.tiles[11 + 5] = GLASS_WALL;
        expect(litWalls(l, lit)).toEqual([]);
    });

    it("lays auras over the floor day and night, and adds light only to a dark room's lamps", () => {
        for (const dark of [true, false]) {
            const { g, blends } = recorder();
            drawAuras(g, room("plasma_orb"), [auraOf("plasma_orb"), auraOf("lamp")], dark);
            expect(new Set(blends)).toEqual(new Set(["source-atop"]));
        }
        const plain = recorder();
        drawAuras(plain.g, room("lamp"), [auraOf("lamp")], true);
        expect(plain.blends).toEqual([]);
        const bloom = recorder();
        drawLights(bloom.g, room("plasma_orb"), [auraOf("plasma_orb")]);
        expect(new Set(bloom.blends)).toEqual(new Set(["lighter"]));
    });
});
