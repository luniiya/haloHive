// What shines in the dark office: lamps, the screens of desks somebody sits at, whatever else is switched on.

import { NEON_LOOP, neonRgb, type AuraLampKind } from "./auraLamps";
import { GLASS_WALL, isDeskKind, isFloorTile, itemBottom, sizeOf, tileAt, TILE, WALL, type Layout } from "./officeModel";
import type { Season } from "./seasonModel";
import type { DeskActivity } from "./styles/types";

/** One flat disc of an aura: how much of the light's radius it spans, and how far it sits beside the middle. */
export type AuraRing = { share: number; rgb: string; strength: number; dx?: number };

/** A pool of light in room art pixels. `rgb` + `strength` = what each of its rings adds. An `aura` paints its own rings
 *  instead, climbs the walls behind it and tints the room by day too. */
export type Light = { x: number; y: number; r: number; rgb: string; strength: number; floor: number; aura?: readonly AuraRing[] };

/** How much wider than tall a pool is: light lying on a floor seen from above. */
const SQUASH = 0.82;

/** The floor tiles a light reaches: it washes over the floor from the foot of the thing, round corners and through doorways,
 *  as far as its pool goes. Glass lets it through, walls do not. So a pool only ever ends at its own round edge or at a wall,
 *  never at the side of a tile. */
export function litTiles(l: Layout, light: Light): { col: number; row: number }[] {
    const spread = Math.max(0, ...(light.aura ?? []).map((ring) => Math.abs(ring.dx ?? 0)));
    const inPool = (col: number, row: number) => {
        const dx = Math.max(0, col * TILE - light.x, light.x - (col + 1) * TILE) - spread;
        const dy = Math.max(0, row * TILE - light.y, light.y - (row + 1) * TILE) / SQUASH;
        return Math.hypot(Math.max(0, dx), dy) <= light.r + 1;
    };
    // seen from the foot of the thing: its shade may well hang in front of the back wall
    const start = { col: Math.floor(light.x / TILE), row: Math.floor(light.floor / TILE - 0.5) };
    if (!isFloorTile(tileAt(l, start.col, start.row))) return [];
    const seen = new Set([start.row * l.cols + start.col]);
    const out = [start];
    for (const at of out)
        for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
            let col = at.col + dc;
            let row = at.row + dr;
            // straight through a pane, not along it
            while (tileAt(l, col, row) === GLASS_WALL) {
                col += dc;
                row += dr;
            }
            const key = row * l.cols + col;
            if (!isFloorTile(tileAt(l, col, row)) || seen.has(key) || !inPool(col, row)) continue;
            seen.add(key);
            out.push({ col, row });
        }
    return out;
}

/** The wall faces standing behind lit floor, each two tiles tall: where an aura climbs. */
export function litWalls(l: Layout, lit: readonly { col: number; row: number }[]): { col: number; row: number }[] {
    return lit.filter((t) => tileAt(l, t.col, t.row - 1) === WALL).flatMap((t) => [{ col: t.col, row: t.row - 1 }, { col: t.col, row: t.row - 2 }]);
}

type Aura = { up: number; r: number; rings: (tick: number) => AuraRing[] };
const VIOLET = "150, 60, 255";
const ELECTRIC = "40, 200, 255";
const LAVENDER = "150, 125, 255";
const DEEP_CYAN = "30, 170, 225";
const AQUA = "30, 225, 195";
const SEA = "20, 120, 205";

/** Breathes between 1 - `depth` and 1. */
const breathe = (tick: number, period: number, depth: number) => 1 - depth * (0.5 + 0.5 * Math.cos((tick / period) * Math.PI * 2));

/** Rings from the outside in: `[share, rgb, strength]`, all breathing together. */
const rings = (glow: number, list: readonly (readonly [number, string, number])[]): AuraRing[] => list.map(([share, rgb, strength]) => ({ share: share * (0.9 + glow * 0.1), rgb, strength: strength * glow }));

/** The auras of the showpiece lamps, `tick` being the office's 250 ms beat. */
const AURAS: Record<AuraLampKind, Aura> = {
    plasma_orb: {
        up: 22,
        r: 76,
        // a slow pulse with the odd crackle in it
        rings: (tick) => rings(breathe(tick, 14, 0.35) * (tick % 11 === 0 ? 0.8 : 1), [
            [1, VIOLET, 0.11], [0.86, VIOLET, 0.1], [0.72, ELECTRIC, 0.08], [0.58, VIOLET, 0.1], [0.44, ELECTRIC, 0.1], [0.3, VIOLET, 0.09],
        ]),
    },
    sunset_lamp: {
        up: 30,
        r: 80,
        rings: (tick) => rings(breathe(tick, 40, 0.12), [
            [1, "225, 25, 150", 0.14], [0.9, "240, 35, 125", 0.08], [0.78, "255, 60, 85", 0.08], [0.65, "255, 95, 50", 0.08],
            [0.51, "255, 135, 25", 0.11], [0.37, "255, 175, 30", 0.13], [0.23, "255, 215, 80", 0.13],
        ]),
    },
    crystal_obelisk: {
        up: 24,
        r: 72,
        rings: (tick) => rings(breathe(tick, 20, 0.25), [
            [1, LAVENDER, 0.09], [0.86, LAVENDER, 0.08], [0.71, DEEP_CYAN, 0.09], [0.56, DEEP_CYAN, 0.09], [0.41, LAVENDER, 0.08], [0.27, DEEP_CYAN, 0.09],
        ]),
    },
    neon_pillar: {
        up: 18,
        r: 58,
        // magenta to one side, cyan to the other: each sways toward violet and swells while the other rests
        rings: (tick) => {
            const sway = Math.sin((tick / NEON_LOOP) * Math.PI * 2);
            return [1, 0.8, 0.6, 0.4, 0.22].flatMap((share) =>
                [-1, 1].map((side) => ({ share, rgb: neonRgb((side > 0 ? 0.5 : 0) + 0.1 + sway * 0.1), strength: 0.08 + side * sway * 0.015, dx: side * 20 })),
            );
        },
    },
    jellyfish_lamp: {
        up: 20,
        r: 74,
        rings: (tick) => rings(breathe(tick, 28, 0.25), [
            [1, SEA, 0.09], [0.86, SEA, 0.08], [0.71, AQUA, 0.09], [0.56, AQUA, 0.09], [0.41, AQUA, 0.08], [0.26, AQUA, 0.08],
        ]),
    },
};
export const isAuraLamp = (kind: string): kind is AuraLampKind => Object.hasOwn(AURAS, kind);

const WARM = "255, 168, 92";
const SCREEN = "120, 200, 255";
const NEON = "70, 225, 255";

export function lightsOf(l: Layout, inUse: ReadonlyMap<string, DeskActivity>, season: Season, tick = 0): Light[] {
    const out: Light[] = [];
    for (const it of l.items) {
        const x = (it.col + sizeOf(it).w / 2) * TILE;
        const floor = itemBottom(it) * TILE;
        const on = (inUse.get(it.id) ?? "empty") !== "empty";
        const light = (up: number, r: number, rgb: string, strength: number) => out.push({ x, y: floor - up, r, rgb, strength: strength * 0.8, floor });
        if (it.kind === "lamp") light(18, 46, WARM, 0.075);
        else if (it.kind === "lavaLamp") light(14, 30, "255, 100, 180", 0.075);
        else if (it.kind === "mushroomLamp") light(10, 28, "255, 130, 130", 0.07);
        else if (it.kind === "moonLamp") light(12, 36, "255, 232, 170", 0.07);
        else if (it.kind === "lantern") light(20, 38, "255, 140, 90", 0.075);
        else if (it.kind === "starLamp") light(18, 30, "255, 214, 110", 0.07);
        else if (isAuraLamp(it.kind)) {
            const { up, r, rings } = AURAS[it.kind];
            const aura = rings(tick);
            out.push({ x, y: floor - up, r, rgb: aura[0]!.rgb, strength: aura[0]!.strength, floor, aura });
        } else if (isDeskKind(it.kind)) {
            // the CEO desk's underglow never goes out; it falls on the floor in front, so the dark desk itself stays dark
            if (it.kind === "ceo_desk") light(-5, 24, NEON, on ? 0.075 : 0.05);
            else if (on) light(18, 22, SCREEN, inUse.get(it.id) === "working" ? 0.085 : 0.05);
        } else if (it.kind === "centerpiece") {
            if (season === "xmas" || season === "halloween" || season === "newyear") light(16, 40, WARM, 0.05);
        } else if (it.kind === "aquarium") light(12, 20, SCREEN, 0.05);
        else if (on && (it.kind === "tv" || it.kind === "arcade")) light(14, 30, SCREEN, 0.07);
    }
    return out;
}

const POOL = [1, 0.74, 0.5, 0.28];
/** An aura is laid over the floor and the walls in its true colours, and only some of it added on top as bloom: light that is
 *  only added turns to mud on a warm floor and bleaches a pale one. */
const LAID = { dark: 1.5, light: 0.8 };
const BLOOM = 0.5;

/** Keeps what is drawn next to the floor a light reaches (and the `walls` behind it), until `g` is restored. */
export function clipToLit(g: CanvasRenderingContext2D, l: Layout, light: Light, walls = true) {
    const lit = litTiles(l, light);
    g.beginPath();
    for (const t of walls ? [...lit, ...litWalls(l, lit)] : lit) g.rect(t.col * TILE, t.row * TILE, TILE, TILE);
    g.clip();
}

/** Fills a light's rings over the tiles it reaches. */
function fillRings(g: CanvasRenderingContext2D, l: Layout, light: Light, rings: readonly AuraRing[], blend: GlobalCompositeOperation, power: number) {
    g.save();
    g.globalCompositeOperation = blend;
    clipToLit(g, l, light, !!light.aura);
    for (const ring of rings) {
        g.fillStyle = `rgba(${ring.rgb}, ${ring.strength * power})`;
        const x = Math.round(light.x + (ring.dx ?? 0));
        const r = Math.round(light.r * ring.share);
        const tall = Math.round(r * SQUASH);
        for (let y = -tall; y <= tall; y++) {
            const half = Math.floor(r * Math.sqrt(1 - (y / (tall + 0.5)) ** 2));
            g.fillRect(x - half, Math.round(light.y) + y, half * 2, 1);
        }
    }
    g.restore();
}

/** Colours the bare room under the auras, day and night. Drawn before the furniture, so nothing standing there is stained. */
export function drawAuras(g: CanvasRenderingContext2D, l: Layout, lights: readonly Light[], dark: boolean) {
    // only over what is drawn: windows keep showing the sky
    for (const light of lights) if (light.aura) fillRings(g, l, light, light.aura, "source-atop", dark ? LAID.dark : LAID.light);
}

/** Adds the pools of light over the dark room, in flat rings so they stay pixel art. */
export function drawLights(g: CanvasRenderingContext2D, l: Layout, lights: readonly Light[]) {
    for (const light of lights) {
        const rings = light.aura ?? POOL.map((share) => ({ share, rgb: light.rgb, strength: light.strength }));
        fillRings(g, l, light, rings, "lighter", light.aura ? BLOOM : 1);
    }
}
