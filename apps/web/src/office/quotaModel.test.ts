import { describe, expect, it } from "vitest";
import { litTiles } from "./lightsModel";
import { defaultLayout, FLOOR_WORK, FOOTPRINT, isFloorTile, itemBottom, tileAt, WALL, type ItemKind, type Layout } from "./officeModel";
import { alarmPulse, beamAngle, CALM, motesAt, previewQuota, quotaLights, quotaSpots, SIGN_W, SWEEP_MS, type Spot } from "./quotaModel";
import { showroomScene } from "./showroomModel";

const EMPTY = { exhausted: true, underused7d: false };
const SPARE = { exhausted: false, underused7d: true };
const BOTH = { exhausted: true, underused7d: true };

const room = (cols: number, items: [ItemKind, number][] = []): Layout => ({
    cols,
    rows: 6,
    tiles: Array.from({ length: cols * 6 }, (_, i) => (i < cols * 2 || i >= cols * 5 || i % cols === 0 || i % cols === cols - 1 ? WALL : FLOOR_WORK)),
    items: items.map(([kind, col], i) => ({ id: `${i}`, kind, col, row: 0 })),
});
const covers = (l: Layout, spot: Spot, w: number) =>
    l.items.filter((it) => FOOTPRINT[it.kind].onWall && itemBottom(it) - 1 === spot.row && it.col < spot.col + w && it.col + FOOTPRINT[it.kind].w > spot.col);

describe("quota on the wall", () => {
    it("hangs nothing at all in a normal office", () => {
        expect(quotaSpots(showroomScene().layout, CALM)).toEqual({ alarm: null, gauge: null, beacons: [] });
        expect(quotaLights(quotaSpots(defaultLayout(), CALM), 0, false)).toEqual([]);
    });

    it("raises sirens and the alarm only when out of quota, the gauge only with fuel to spare", () => {
        const l = showroomScene().layout;
        const out = quotaSpots(l, EMPTY);
        expect(out.alarm).not.toBeNull();
        expect(out.gauge).toBeNull();
        expect(out.beacons).toHaveLength(3);
        const spare = quotaSpots(l, SPARE);
        expect(spare).toMatchObject({ alarm: null, beacons: [] });
        expect(spare.gauge).not.toBeNull();
    });

    it("keeps to bare back wall, apart from each other", () => {
        const l = showroomScene().layout;
        const { alarm, gauge, beacons } = quotaSpots(l, BOTH);
        const all = [{ spot: alarm!, w: SIGN_W }, ...beacons.map((spot) => ({ spot, w: 1 }))];
        for (const { spot, w } of all) {
            expect(covers(l, spot, w)).toEqual([]);
            for (let i = 0; i < w; i++) expect(isFloorTile(tileAt(l, spot.col + i, spot.row + 1))).toBe(true);
        }
        const tiles = [...all, { spot: gauge!, w: SIGN_W }].flatMap(({ spot, w }) => Array.from({ length: w }, (_, i) => `${spot.col + i},${spot.row}`));
        expect(new Set(tiles).size).toBe(tiles.length);
    });

    it("still sounds the alarm on a wall with no room left, and copes with no wall", () => {
        const full = room(8, [["window", 1], ["window", 3], ["window", 5]]);
        const { alarm, beacons } = quotaSpots(full, EMPTY);
        expect(alarm).not.toBeNull();
        expect(beacons).toHaveLength(1);
        expect(quotaSpots({ ...full, tiles: full.tiles.map(() => FLOOR_WORK) }, BOTH)).toEqual({ alarm: null, gauge: null, beacons: [] });
    });

    it("throws its colour on the floor below", () => {
        const l = room(16);
        const lights = quotaLights(quotaSpots(l, BOTH), 1000, false);
        expect(lights).toHaveLength(4);
        for (const light of lights) expect(litTiles(l, light).length).toBeGreaterThan(0);
    });
});

describe("motion", () => {
    it("sweeps smoothly from wall to wall, neighbours against each other", () => {
        for (let ms = 0; ms < SWEEP_MS * 2; ms += 50) for (const i of [0, 1, 2]) expect(Math.sin(beamAngle(ms, i))).toBeGreaterThanOrEqual(0);
        expect(beamAngle(100, 0)).toBeGreaterThan(beamAngle(0, 0));
        expect(beamAngle(100, 1)).toBeLessThan(beamAngle(0, 1));
    });

    it("flashes far less than three times a second, and holds still on request", () => {
        expect(1000 / SWEEP_MS).toBeLessThan(1);
        expect(alarmPulse(0, false)).toBe(0);
        expect(alarmPulse(SWEEP_MS / 2, false)).toBe(1);
        expect(alarmPulse(0, true)).toBe(alarmPulse(900, true));
        expect(motesAt(0, true)).toEqual(motesAt(900, true));
    });

    it("fades motes in and out", () => {
        for (const m of motesAt(12345, false)) {
            expect(m.alpha).toBeGreaterThanOrEqual(0);
            expect(m.alpha).toBeLessThanOrEqual(1);
        }
    });
});

it("previews a state from the address", () => {
    expect(previewQuota("?quota=exhausted&event=none")).toEqual(EMPTY);
    expect(previewQuota("?quota=underused")).toEqual(SPARE);
    expect(previewQuota("?quota=plenty")).toBeNull();
    expect(previewQuota("")).toBeNull();
});
