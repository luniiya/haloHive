// The pastel style's outside: a big cloud surrounds the office. By day the site's
// gingham-pastel sky with its smiling sun and floating particles; by night its space theme. Pure shapes and pixel maps live here.

import type { PixelMap } from "./chibis";
import { tileAt, TILE, VOID, wallRises, type Layout } from "./officeModel";
import { hash2 } from "./outsideModel";

/** One round puff of the cloud under the room, in room art pixels. */
export type Puff = { x: number; y: number; r: number };

/** The cloud around the office, for any room shape: puffs along every side that faces open sky, fatter underneath
 *  (it holds the room up) with a second row under the lowest edges. */
export function cloudPuffs(l: Layout): Puff[] {
    const solid = (c: number, r: number) => tileAt(l, c, r) !== VOID || wallRises(l, c, r);
    const out: Puff[] = [];
    // [towards the neighbour, where the edge's middle is, smallest radius]
    const sides: [number, number, number, number, number][] = [
        [0, -1, 0.5, 0, 9],
        [-1, 0, 0, 0.5, 10],
        [1, 0, 1, 0.5, 10],
        [0, 1, 0.5, 1, 15],
    ];
    for (let r = 0; r < l.rows; r++)
        for (let c = 0; c < l.cols; c++) {
            if (!solid(c, r)) continue;
            sides.forEach(([dc, dr, fx, fy, base], side) => {
                if (solid(c + dc, r + dr)) return;
                const x = (c + fx) * TILE;
                const y = (r + fy) * TILE;
                // every third one or so billows out, so the outline is lumpy and not a lace trim
                const big = hash2(c, r, 23 + side) % 3 === 0 ? 10 : 0;
                out.push({ x: x + dc * 3, y: y + dr * 3, r: base + (hash2(c, r, 11 + side) % 4) + big });
                if (dr === 1 && c % 2 === 0) out.push({ x: x + 8, y: y + 12, r: 14 + (hash2(c, r, 17) % 8) });
            });
        }
    return out;
}

// the site's floating particles: X = the particle's own color, O = white outline
export const FLOATIES: PixelMap[] = [
    [".OO...OO.", "OXXO.OXXO", "OXWXOXXXO", "OXXXXXXXO", ".OXXXXXO.", "..OXXXO..", "...OXO...", "....O...."],
    [".....O.....", "....OXO....", "....OXO....", "OOOOXWXOOOO", "OXXXXXXXXXO", ".OXXXXXXXO.", "..OXXXXXO..", "..OXXOXXO..", ".OXXO.OXXO.", ".OOO...OOO."],
    ["...OOO...", "..OXXXO..", ".OOXXXOO.", "OXXOYOXXO", "OXXYYYXXO", "OXXOYOXXO", ".OOXXXOO.", "..OXXXO..", "...OOO..."],
    ["...X...", "...X...", "..XWX..", "XXWWWXX", "..XWX..", "...X...", "...X..."],
];
export const FLOATY_COLORS = ["#ff9ec7", "#c9b6ff", "#a8dcff", "#ffb3d6", "#ffd27a", "#9fe6bd"];

/** Where particle `i` is after `sec` seconds on a `w x h` sky: rising, swaying, back in from the bottom once gone. */
export function floatyAt(i: number, sec: number, w: number, h: number): { x: number; y: number } {
    const span = h + 24;
    const speed = 5 + (hash2(i, 1, 41) % 8);
    const start = hash2(i, 2, 41) % span;
    const y = ((((start - sec * speed) % span) + span) % span) - 12;
    const x = (hash2(i, 3, 41) % Math.max(1, w)) + Math.sin(sec * 0.9 + i) * 6;
    return { x: Math.round(x), y: Math.round(y) };
}

// the site's seal pup napping on its pillow, with its halo above
export const HALO: PixelMap = ["..........yyyyyyyyy..........", "........yy.........yy........", "..........yyyyyyyyy..........", "............................."];
export const SEAL: PixelMap = [".............OOOOOOO.........", "...........OOWWWWWWWOO.......", "..........OSWWWWWWWWWWO......", ".........OSWWWWWWWWWWWWO.....", "........OOSWOOWWWOOWWWWO.....", "...OOO.OSSWWWWWWWWWWWWWO.....", "..OSSSOSWWWWWWOOWMMMWOOWO....", "..OSSSWWWWWWWWOOMMOMMOOWWO...", "...OSWWWWWWWWPPWMOMOMWPPWO...", "....OSWWWWWWWWWWWMMMWWWWWO...", ".QQOSSSWWWWWWWOOWWWWWWWWO.QQ.", "QLLOSSOOWWWWWWWWOWWWWWOOWOLLQ", "QLLLLLLLLLLLLLLLLLLLLLLLLLLLQ", "QKKKKKKKKKKKKKKKKKKKKKKKKKKKQ", "QKKDKKKKKKKKKKKKKKKKKKKKKDKKQ", "QKKKKKKKKKKKKKKKKKKKKKKKKKKKQ", ".QQKKKKKKKKKKKKKKKKKKKKKKKQQ.", "QQ.QQQQQQQQQQQQQQQQQQQQQQQ.QQ"];
export const SEAL_INK = { O: "#3a2c4f", W: "#ffffff", S: "#d9d9d9", M: "#cfe2f3", P: "#ea9999", Q: "#e58fb5", L: "#ffe9f3", K: "#ffcfe3", D: "#f2a9c9", y: "#f6c445" };

export const SUN: PixelMap = [
    "........r........",
    "........r........",
    "..r.....r.....r..",
    "...r.........r...",
    "......ssssss.....",
    ".....sssssss.....",
    "....ssssssssss...",
    "....sseosssesss..",
    "rrr.sseosssesrrr.",
    "....sbsmsssmbs...",
    "....sssmmmssss...",
    ".....sssssss.....",
    "......sssss......",
    "...r.........r...",
    "..r.....r.....r..",
    "........r........",
    "........r........",
];

/** The site's light-space nebula ribbons: three wavy bands of soft ellipses across a `w x h` sky. `c` picks the color. */
export type Wisp = { x: number; y: number; rx: number; ry: number; alpha: number; c: number };
export const RIBBON_COLORS = [[255, 198, 230], [226, 200, 255], [196, 242, 228]] as const;

export function ribbonWisps(w: number, h: number): Wisp[] {
    const rand = (i: number, k: number, salt: number) => (hash2(i, k, salt) % 1000) / 1000;
    const out: Wisp[] = [];
    for (let k = 0; k < 3; k++)
        for (let i = 0; i <= 30; i++) {
            const x = (i / 30) * w;
            const y = h * (0.16 + 0.3 * k) + Math.sin((x / w) * Math.PI * 1.8 + k * 1.7) * h * 0.05 + (rand(i, k, 51) - 0.5) * h * 0.02;
            out.push({ x: Math.round(x), y: Math.round(y), rx: Math.round(w * (0.035 + rand(i, k, 52) * 0.03)), ry: Math.round(h * (0.012 + rand(i, k, 53) * 0.014)), alpha: 0.18 + rand(i, k, 54) * 0.16, c: k });
        }
    return out;
}
