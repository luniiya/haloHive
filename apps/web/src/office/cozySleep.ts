// An agent asleep on the couch: its head sunk sideways into a pillow by the armrest, the rest of it curled up under a
// blanket. Works on any agent sprite (an office pack's too), so nobody needs a pose of its own. The shapes are pure
// pixel maps; only `tuckIn` paints.

import type { PixelMap } from "./chibis";
import { rotOf, TILE, type Item } from "./officeModel";
import { Painter, type Sprite } from "./paint";

/** Where the head points on screen. On a couch seen from the side they lie along it, head up. */
export type Lie = "left" | "right" | "up";
type Placed = { x: number; y: number; map: PixelMap };
export type Bed = { w: number; h: number; body: { x: number; y: number }; /** Rows of the body that show; the blanket hides the rest. */ shown: number; pillow: Placed; blanket: Placed };

const PILLOW = { o: "#a99fc4", w: "#fffdf8", s: "#e3dcf0" };
/** Soft fabrics that stand out on both offices' couches. */
export const BLANKETS = [
    { l: "#a8577a", b: "#f2a0bd", f: "#ffe3ec", p: "#ffd0de", s: "#d97f9f" },
    { l: "#a87a35", b: "#f5cf7a", f: "#fff3d2", p: "#ffe7ad", s: "#dcae55" },
    { l: "#3f8570", b: "#8fd9bb", f: "#e2f8ee", p: "#c0eeda", s: "#69b898" },
    { l: "#a65f45", b: "#f4ad8c", f: "#ffe8dc", p: "#ffd0b9", s: "#d98a68" },
] as const;

/** Which way somebody on place `n` of a couch lies: heads at the armrests, feet to the middle. */
export const lieOn = (couch: Pick<Item, "kind" | "rot">, n: number): Lie => (rotOf(couch) % 2 ? "up" : n ? "right" : "left");

/** Pixels a sleeper has along the couch: its own half, or nearly all of it when nobody sits on the other. */
export const roomFor = (lie: Lie, alone: boolean): number => (lie === "up" ? (alone ? 30 : 18) : alone ? 32 : 18);

/** A filled shape from its rows' (or columns') extents, outlined where it ends. */
function fill(w: number, h: number, inside: (x: number, y: number) => boolean, ink: (x: number, y: number) => string, line: string): PixelMap {
    return Array.from({ length: h }, (_, y) =>
        Array.from({ length: w }, (_, x) => {
            if (!inside(x, y)) return ".";
            return inside(x - 1, y) && inside(x + 1, y) && inside(x, y - 1) && inside(x, y + 1) ? ink(x, y) : line;
        }).join(""),
    );
}

const rounded = (w: number, h: number) => (x: number, y: number) =>
    x >= 0 && y >= 0 && x < w && y < h && Math.min(x, w - 1 - x) + Math.min(y, h - 1 - y) >= 2;

/** How far column `x` of a `w` wide head sinks into the pillow: it leans to the left in crisp one-pixel steps. */
export const lean = (x: number, w: number): number => Math.floor((w - 1 - x) / 4);

/**
 * Pillow, body and blanket for a sprite of `w` x `h` whose face ends at row `chin`. For the "left" lie (the "right" one
 * is its mirror image) or "up"; `breath` lifts the blanket by a pixel.
 */
export function bedFor(lie: Lie, w: number, chin: number, room: number, breath: 0 | 1): Bed {
    const dots = (x: number, y: number) => (x % 4 === 1 && y % 4 === 0) || (x % 4 === 3 && y % 4 === 2);
    if (lie === "up") {
        const long = Math.max(6, room - 2 - chin) + breath;
        const top = 3 + chin - breath;
        const wide = Math.max(14, w);
        const left = Math.floor((wide - w) / 2);
        const pillow = fill(w, 8, rounded(w, 8), (_, y) => (y > 5 ? "s" : "w"), "o");
        const blanket = fill(wide, long, rounded(wide, long), (x, y) => (y < 3 ? "f" : y > long - 3 || x > wide - 3 ? "s" : dots(x, y) ? "p" : "b"), "l");
        return { w: wide, h: top + long, body: { x: left, y: 2 }, shown: chin + 2, pillow: { x: left, y: 0, map: pillow }, blanket: { x: 0, y: top, map: blanket } };
    }
    // one row spare on top of the blanket for the breath
    const top = chin + 1;
    const long = Math.max(12, room - 3);
    const height = 11;
    // tucked in under the chin, up over the hip, down to the feet
    const roof = (x: number) => (x < w - 3 ? 3 : x < w - 1 ? 2 : x < long - 5 ? 1 : x < long - 3 ? 2 : 4) - breath;
    const inside = (x: number, y: number) => x >= 0 && x < long && y >= roof(x) + (x ? 0 : 1) && y < height && !(y === height - 1 && (x === 0 || x === long - 1));
    const blanket = fill(long, height, inside, (x, y) => (x < w - 3 && y < roof(x) + 3 ? "f" : y > height - 3 ? "s" : dots(x, y) ? "p" : "b"), "l");
    const pillow = fill(15, 10, rounded(15, 10), (_, y) => (y > 6 ? "s" : "w"), "o");
    return { w: 3 + long, h: top + height, body: { x: 2, y: 0 }, shown: chin + 2, pillow: { x: 0, y: top - 5, map: pillow }, blanket: { x: 3, y: top, map: blanket } };
}

/** `body` = where the sleeper lies in it. */
export type Tucked = Sprite & Pick<Bed, "body">;
const cache = new WeakMap<Sprite, Map<string, Tucked>>();

/** The sleeping sprite with its bedding. `blanket` picks a fabric (neighbours should get different ones). Painted once per look. */
export function tuckIn(sp: Sprite, lie: Lie, chin: number, room: number, breath: 0 | 1, blanket: number): Tucked {
    const key = `${lie}:${chin}:${room}:${breath}:${blanket}`;
    let looks = cache.get(sp);
    if (!looks) cache.set(sp, (looks = new Map()));
    let out = looks.get(key);
    if (!out) looks.set(key, (out = paintBed(sp, lie, bedFor(lie, sp.w, chin, room, breath), BLANKETS[blanket % BLANKETS.length]!)));
    return out;
}

function paintBed(sp: Sprite, lie: Lie, bed: Bed, fabric: (typeof BLANKETS)[number]): Tucked {
    const scale = sp.img.width / sp.w;
    const p = new Painter(bed.w * scale, bed.h * scale);
    p.g.scale(scale, scale);
    if (lie === "right") p.g.transform(-1, 0, 0, 1, bed.w, 0);
    p.map(bed.pillow.x, bed.pillow.y, bed.pillow.map, PILLOW);
    const shown = Math.min(sp.h, bed.shown);
    for (let x = 0; x < sp.w; x++) p.g.drawImage(sp.img, x * scale, 0, scale, shown * scale, bed.body.x + x, bed.body.y + (lie === "up" ? 0 : lean(x, sp.w)), 1, shown);
    p.map(bed.blanket.x, bed.blanket.y, bed.blanket.map, fabric);
    return { img: p.c, w: bed.w, h: bed.h, body: bed.body };
}

/** Top-left (art pixels) of a sleeper's sprite on place `n` of a couch. */
export function bedSpot(couch: Pick<Item, "kind" | "rot" | "col" | "row">, n: number, size: { w: number; h: number }): { x: number; y: number } {
    const [left, top] = [couch.col * TILE, couch.row * TILE];
    const rot = rotOf(couch);
    // along a couch seen from the side; the second one starts on the lower cushion
    if (rot % 2) return { x: left + (rot === 1 ? 10 : 6) - Math.round(size.w / 2), y: top - 7 + n * 16 };
    // feet to the middle; from behind only the tops of their heads show over the backrest
    return { x: n ? left + 2 * TILE + 2 - size.w : left - 2, y: rot === 2 ? top - 13 : top + 12 - size.h };
}
