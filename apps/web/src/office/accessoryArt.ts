// Pixel art for the accessories, and where each one sits on a head: on any agent, from any side, and lying in bed.
// Everything but `outlineOf` and `drawAccessory` is pure.

import type { Accessory } from "./accessoryModel";
import type { Chibi, Facing, Head, PixelMap, Pose } from "./chibis";
import { lean, type Bed, type Lie } from "./cozySleep";
import type { Sprite } from "./paint";
import { headTop, NIGHT_SHADE } from "./seasonArt";

export type Pixel = { x: number; y: number; color: string };

const INK: Record<string, string> = {
    // bow
    m: "#b03a6e", P: "#ffa6cd", p: "#f57fb3", W: "#fff0f7", R: "#e85a98",
    // star and halo
    a: "#a8641c", A: "#d9871f", Y: "#ffd34d", y: "#ffec9e", O: "#f5a92e",
    // sprout
    G: "#2c7a45", l: "#a4ec7c", g: "#5cc45f",
    // cat ears
    K: "#3a2c4f", f: "#d9c8f7", i: "#ff9ec4",
};
const BLUSH = "#ff8fb4";

const BOW: PixelMap = [
    ".......mmm.",
    ".mmm..mWPPm",
    "mWPPmRRpPPm",
    "mPPpRRRpPPm",
    "mPPpRm.mpPm",
    "mPpm....mm.",
    ".mm........",
];
const STAR: PixelMap = [
    "...a...",
    "..aYa..",
    "aayyYaa",
    "aYyYYOa",
    ".aYYOa.",
    ".aOaOa.",
    ".aa.aa.",
];
/** Its leaves sway a pixel to either side. */
const SPROUT: readonly PixelMap[] = [
    [".GG...GG.", "GllG.GllG", "GlggGglgG", ".GGgGgGG.", "...GgG...", "....G...."],
    ["......GG.", ".GG..GllG", "GllGGglgG", "GlggGgGG.", ".GGGgG...", "....G...."],
];
const CAT_EAR: PixelMap = [".K..", "KfK.", "KfiK", "KiiK"];
const HALO: PixelMap = ["..YYYYY..", "YO.....OY", "OA.....AO", "..AAAAA.."];
const LENS: PixelMap = [".###.", "#...#", "#...#", "#...#", ".###."];

function stamp(map: PixelMap, left: number, top: number, inks: Record<string, string> = INK): Pixel[] {
    return map.flatMap((row, dy) => [...row].flatMap((ink, dx) => (inks[ink] ? [{ x: left + dx, y: top + dy, color: inks[ink]! }] : [])));
}
const centered = (map: PixelMap, x: number, y: number) => stamp(map, x - (map[0]!.length >> 1), y - (map.length >> 1));
const mirrored = (map: PixelMap): PixelMap => {
    const w = Math.max(...map.map((row) => row.length));
    return map.map((row) => [...row.padEnd(w, ".")].reverse().join(""));
};

/** A head as it is seen right now. `flip` = its mirror image, in a frame of `w` pixels. */
export type Seen = { head: Head; /** The head's first row in the frame. */ top: number; w: number; flip: boolean; from: "front" | "side" | "back"; brightRims: boolean };

/** `frame` is what is drawn; a whale's spout is over its head, not part of it. */
export function seenHead(chibi: Chibi, frame: PixelMap, pose: Pose, facing: Facing): Seen {
    const above = pose === "work" ? (chibi.above ?? 0) : 0;
    const side = pose === "walk" && facing !== "down" ? chibi.head.side : undefined;
    const seen = { top: above + headTop(frame.slice(above)).y, w: frame[0]!.length, brightRims: !!chibi.brightRims };
    if (!side) return { ...seen, head: chibi.head.front, flip: false, from: "front" };
    if (facing === "up") return { ...seen, head: chibi.head.front, flip: true, from: "back" };
    return { ...seen, head: side, flip: facing === "left", from: "side" };
}

/** A pack's own art only tells where its outline is, not where its face is. */
export function outlinedHead(frame: PixelMap): Seen {
    const { x, y } = headTop(frame);
    const row = frame[Math.min(frame.length - 1, y + 2)]!;
    const [l, r] = [row.search(/[^.]/), row.replace(/\.+$/, "").length - 1];
    const mid = Math.floor(x);
    return { head: { top: [mid, 0], ears: [[l, 1], [r, 1]], pin: [r - 1, 0] }, top: y, w: row.length, flip: false, from: "front", brightRims: false };
}

const outlines = new WeakMap<Sprite, PixelMap>();
/** What is not see-through in a painted sprite, read once. */
export function outlineOf(sp: Sprite): PixelMap {
    let map = outlines.get(sp);
    if (!map) {
        const { data } = sp.img.getContext("2d")!.getImageData(0, 0, sp.w, sp.h);
        map = Array.from({ length: sp.h }, (_, y) => Array.from({ length: sp.w }, (_, x) => (data[(y * sp.w + x) * 4 + 3]! > 127 ? "#" : ".")).join(""));
        outlines.set(sp, map);
    }
    return map;
}

/** The pixels of an accessory in its agent's frame (they may stick out of it). `step` moves the ones that move. */
export function accessoryPixels(id: Accessory, seen: Seen, step: number): Pixel[] {
    return art(id, seen, step).map((p) => ({ ...p, x: seen.flip ? seen.w - 1 - p.x : p.x, y: p.y + seen.top }));
}

function art(id: Accessory, { head, from, brightRims }: Seen, step: number): Pixel[] {
    const [x, y] = head.top;
    const [pinX, pinY] = head.pin;
    switch (id) {
        case "kawaii_bow":
            return [...centered(BOW, pinX, pinY - 1), ...(from === "back" ? [] : blush(head))];
        case "star_clip":
            return centered(STAR, pinX + 2, pinY - 1);
        case "sprout": {
            const [tx, ty] = head.tuft ?? head.top;
            const map = SPROUT[Math.floor(step / 4) % 2]!;
            return stamp(map, tx - 4, ty - map.length);
        }
        case "cat_ears": {
            const [[lx, ly], [rx, ry]] = head.ears;
            return [...stamp(CAT_EAR, lx, ly - CAT_EAR.length + 1), ...stamp(mirrored(CAT_EAR), rx - 3, ry - CAT_EAR.length + 1)];
        }
        case "mini_halo":
            return stamp(HALO, x - 4, y - 6 - (Math.floor(step / 4) % 2));
        case "round_glasses":
            return from === "back" ? [] : glasses(head, brightRims, from === "side");
    }
}

function blush({ eyes }: Head): Pixel[] {
    if (!eyes) return [];
    const row = eyes.y + 2;
    const right = eyes.x.at(-1)!;
    return [...(eyes.x.length > 1 ? [-1, -2] : []).map((d) => ({ x: eyes.x[0]! + d, y: row, color: BLUSH })), ...[1, 2].map((d) => ({ x: right + d, y: row, color: BLUSH }))];
}

function glasses(head: Head, bright: boolean, side: boolean): Pixel[] {
    const rim = bright ? "#ff6b7f" : "#33264a";
    // no known face: they are pushed up on the head
    const { x: xs, y } = head.eyes ?? { x: [head.top[0] - 2, head.top[0] + 3], y: 1 };
    const px = xs.flatMap((x) => stamp(LENS, x - 2, y - 2, { "#": rim }));
    for (let x = xs[0]! + 3; xs.length > 1 && x < xs[1]! - 2; x++) px.push({ x, y: y - 1, color: rim });
    if (side) for (let d = 3; d < 6; d++) px.push({ x: xs[0]! - d, y: y - 1, color: rim });
    return px;
}

/** The same pixels on a head on its pillow: they lean with it. */
export function inBed(pixels: readonly Pixel[], bed: Pick<Bed, "w" | "body">, lie: Lie, w: number): Pixel[] {
    return pixels.map((p) => {
        const x = bed.body.x + p.x;
        return { ...p, x: lie === "right" ? bed.w - 1 - x : x, y: bed.body.y + p.y + (lie === "up" ? 0 : lean(p.x, w)) };
    });
}

/** How far pixels reach over row `top`. */
export const riseOver = (pixels: readonly Pixel[], top: number): number => pixels.reduce((rise, p) => Math.max(rise, top - p.y), 0);

/** `(left, top)` = where the frame is drawn. */
export function drawAccessory(g: CanvasRenderingContext2D, pixels: readonly Pixel[], left: number, top: number, shaded: boolean) {
    for (const color of shaded ? [null, NIGHT_SHADE] : [null])
        for (const p of pixels) {
            g.fillStyle = color ?? p.color;
            g.fillRect(left + p.x, top + p.y, 1, 1);
        }
}
