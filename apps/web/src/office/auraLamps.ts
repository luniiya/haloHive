// The showpiece lamps both styles share. The dark bodies are baked and dim with the room; everything that shines is painted
// live on top, so it keeps its colour after dark. The big auras they cast are in lightsModel.

import { Painter } from "./paint";
import type { ItemSprite } from "./styles/types";

export type AuraLampKind = "plasma_orb" | "sunset_lamp" | "crystal_obelisk" | "neon_pillar" | "jellyfish_lamp";

const SHADOW = "rgba(20, 16, 30, 0.18)";
const INK = "#171326";
const BODY = "#2d2745";
const LIT = "#5a5080";
const EDGE = "#8f86b8";

type G = CanvasRenderingContext2D;
const dot = (g: G, x: number, y: number, color: string, w = 1, h = 1) => {
    g.fillStyle = color;
    g.fillRect(x, y, w, h);
};

/** Half the width of a disc `r` pixels in radius, `dy` rows from its middle (discs have an even width). */
const halfAt = (r: number, dy: number) => Math.round(Math.sqrt(Math.max(0, r * r - (dy + 0.5) ** 2)));
function disc(g: G, cx: number, cy: number, r: number, color: string) {
    for (let dy = -r; dy < r; dy++) dot(g, cx - halfAt(r, dy), cy + dy, color, halfAt(r, dy) * 2);
}

/** A repeatable random number in [0, 1). */
const noise = (a: number, b: number) => {
    const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
    return v - Math.floor(v);
};

/** Where something swinging between 0 and `span` is, easing at both ends. */
const drift = (tick: number, period: number, span: number, phase = 0) => Math.round((0.5 - 0.5 * Math.cos(((tick + phase) / period) * Math.PI * 2)) * span);

function footing(w: number, h: number, inset: number): Painter {
    return new Painter(w, h).rect(inset, h - 3, w - inset * 2 + 1, 2, SHADOW).rect(inset + 1, h - 1, w - inset * 2 - 1, 1, SHADOW);
}

const live = (p: Painter, overlay: NonNullable<ItemSprite["overlay"]>, dx = 0): ItemSprite => ({ ...p.done(), dx, live: true, overlay });

/** A glass ball of lightning on a dark pedestal. */
function plasmaOrb(line: string): ItemSprite {
    const p = footing(20, 36, 4);
    p.box(4, 30, 12, 5, BODY, line).rect(5, 31, 10, 1, LIT).rect(5, 31, 3, 1, EDGE);
    p.box(7, 22, 6, 9, BODY, line).rect(8, 23, 1, 7, LIT);
    p.box(5, 18, 10, 4, BODY, line).rect(6, 19, 8, 1, LIT).rect(6, 19, 2, 1, EDGE);
    disc(p.g, 10, 10, 10, line);
    disc(p.g, 10, 10, 9, "#2b1259");
    return live(p, (g, x, y, tick) => {
        const cx = x + 10;
        const cy = y + 10;
        disc(g, cx, cy, 9, "#7a3df0");
        disc(g, cx, cy, 8, "#2b1259");
        disc(g, cx, cy, 6, "#3f1a86");
        disc(g, cx, cy, 4, "#6630c4");
        // each bolt leaps from the core to the glass along its own crooked way, never twice the same
        for (let bolt = 0; bolt < 6; bolt++) {
            const angle = (bolt / 6) * Math.PI * 2 + tick * 0.07 + (noise(bolt, tick) - 0.5) * 0.5;
            const [glow, core] = bolt % 2 ? ["#26c6ff", "#b8fbff"] : ["#c04dff", "#f6c4ff"];
            let bend = 0;
            for (let r = 2; r <= 8; r++) {
                bend += (noise(bolt * 13 + r, tick) - 0.5) * 0.45;
                const bx = Math.floor(cx + Math.cos(angle + bend) * r);
                const by = Math.floor(cy + Math.sin(angle + bend) * r);
                dot(g, bx, by, r < 6 ? core! : glow!);
                if (r === 5 && noise(bolt, tick + 7) > 0.4) dot(g, bx + (bolt % 2 ? 1 : -1), by + 1, glow!);
                if (r === 8) dot(g, bx, by, "#ffffff");
            }
        }
        disc(g, cx, cy, 2, tick % 4 ? "#f3d6ff" : "#ffffff");
        // the shine on the glass
        dot(g, cx - 5, cy - 7, "rgba(255, 255, 255, 0.85)", 3);
        dot(g, cx - 7, cy - 5, "rgba(255, 255, 255, 0.85)", 1, 3);
        dot(g, cx + 4, cy + 6, "rgba(140, 245, 255, 0.6)", 2);
        // light spilling on the collar
        dot(g, x + 7, y + 19, tick % 3 ? "#8b5cf0" : "#52d8ff", 6);
    }, -2);
}

const SUNSET = ["#fff3b0", "#ffe07a", "#ffc552", "#ffa53f", "#ff863f", "#ff684c", "#ff4d68", "#f53c86", "#d6339c", "#a92fa8"];

/** A slim projector whose lens holds a little sunset. */
function sunsetLamp(line: string): ItemSprite {
    const p = footing(16, 32, 3);
    p.box(3, 27, 10, 4, BODY, line).rect(4, 28, 8, 1, LIT).rect(4, 28, 3, 1, EDGE);
    p.box(6, 12, 4, 16, BODY, line).rect(7, 13, 1, 14, EDGE);
    p.box(0, 5, 3, 6, BODY, line).box(13, 5, 3, 6, BODY, line);
    disc(p.g, 8, 8, 8, line);
    disc(p.g, 8, 8, 7, BODY);
    p.rect(5, 2, 4, 1, EDGE);
    return live(p, (g, x, y, tick) => {
        for (let dy = -5; dy < 5; dy++) dot(g, x + 8 - halfAt(5, dy), y + 8 + dy, SUNSET[dy + 5]!, halfAt(5, dy) * 2);
        // heat haze sinking through the sun
        const band = tick % 12;
        if (band < 9) dot(g, x + 8 - halfAt(5, band - 4), y + 4 + band, "rgba(255, 255, 255, 0.35)", halfAt(5, band - 4) * 2);
        dot(g, x + 5, y + 5, "#ffffff", 2);
        dot(g, x + 7, y + 14, "#ff7a4a", 2, 2);
        dot(g, x + 5, y + 28, "rgba(255, 130, 90, 0.7)", 6);
    });
}

const CRYSTAL = [
    "....##....", "...#Wc#...", "...#Wc#...", "..#WWcv#..", "..#WWcv#..", ".#WWcccv#.", ".#WwcccvV#", "#WwwcccvV#",
    "#WwwcccvV#", "#WwwcccvV#", "#wwwccvvV#", ".#wwccvV#.", ".#wwccvV#.", "..#wccV#..", "..#wcvV#..", "...#cV#...", "...#cV#...", "....##....",
];
const CRYSTAL_INK: Record<string, string> = { "#": "#5a54d6", W: "#ffffff", w: "#c9fbff", c: "#6eeaff", v: "#a99bff", V: "#7b63f0" };

/** How far the crystal has sunk from the top of its float at a tick. */
export const crystalBob = (tick: number) => drift(tick, 20, 4);

/** A crystal afloat over an obsidian plinth, shedding motes of light. */
function crystalObelisk(line: string): ItemSprite {
    const p = footing(18, 42, 2);
    p.box(2, 36, 14, 5, INK, line).rect(3, 37, 12, 1, LIT).rect(3, 37, 4, 1, EDGE);
    p.box(4, 30, 10, 7, INK, line).rect(5, 31, 8, 1, LIT).rect(5, 32, 1, 4, BODY).rect(11, 32, 2, 4, "#0d0a18");
    p.box(5, 27, 8, 4, BODY, line).rect(6, 28, 6, 1, EDGE);
    return live(p, (g, x, y, tick) => {
        const beat = drift(tick, 20, 2);
        // the plinth's socket brightens as the crystal comes down
        dot(g, x + 6, y + 28, ["#3fa9d8", "#6eeaff", "#d5fdff"][beat]!, 6);
        dot(g, x + 7, y + 26, "rgba(110, 234, 255, 0.45)", 4, 2);
        for (const [rx, ry, w, h] of [[8, 32, 2, 1], [7, 33, 1, 2], [10, 33, 1, 2], [8, 35, 2, 1]] as const) dot(g, x + rx, y + ry, beat ? "#7ff0ff" : "#8f86ff", w, h);
        const top = y + 1 + crystalBob(tick);
        CRYSTAL.forEach((row, j) => {
            for (let i = 0; i < row.length; i++) if (row[i] !== ".") dot(g, x + 4 + i, top + j, CRYSTAL_INK[row[i]!]!);
        });
        // a glint sliding down the facets
        const glint = tick % 24;
        if (glint < 13) dot(g, x + 7, top + 2 + glint, "#ffffff", 3);
        for (let i = 0; i < 7; i++) {
            const age = (tick + i * 5) % 30;
            const lap = Math.floor((tick + i * 5) / 30);
            const side = i % 2 ? 14 : 0;
            const mx = x + side + Math.floor(noise(i, lap) * 3) + (age % 8 < 4 ? 0 : 1);
            dot(g, mx, y + 34 - age, age < 20 ? (i % 3 ? "#b6fbff" : "#d9c6ff") : "rgba(160, 200, 255, 0.55)", 1, i % 3 === 0 && age < 20 ? 2 : 1);
        }
    }, -1);
}

const PINK = [255, 45, 175] as const;
const CYAN = [35, 225, 255] as const;

/** The pillar's colour `at` 0 (magenta) to 1 (cyan) round the loop and back, as "r, g, b". */
export function neonRgb(at: number): string {
    const mix = 0.5 - 0.5 * Math.cos(at * Math.PI * 2);
    // steep in the middle: two clean colours with a violet seam, not one muddy blend
    const t = Math.min(1, Math.max(0, (mix - 0.5) * 1.8 + 0.5));
    return PINK.map((v, i) => Math.round(v + (CYAN[i]! - v) * t)).join(", ");
}
/** How long the pillar's colours take to run up the bar, in ticks. */
export const NEON_LOOP = 32;

/** A tall bar of two neon tubes, its colours running upwards, mirrored in the floor. */
function neonPillar(line: string): ItemSprite {
    const p = new Painter(16, 42);
    p.rect(2, 35, 13, 2, SHADOW);
    p.box(2, 31, 12, 5, "#4a4f6b", line).rect(3, 32, 10, 1, "#aeb6d6").rect(3, 32, 3, 1, "#e6ebff").rect(3, 34, 10, 1, "#30344c");
    p.box(3, 0, 10, 32, INK, line).box(4, 0, 8, 3, "#6b7192", line).rect(5, 1, 4, 1, "#e6ebff").box(4, 29, 8, 3, "#6b7192", line).rect(5, 30, 4, 1, "#e6ebff");
    return live(p, (g, x, y, tick) => {
        const color = (row: number, tube: number) => neonRgb((row / 64) + tick / NEON_LOOP + tube / 2);
        for (let row = 3; row < 29; row++) {
            const spark = (row + tick * 2) % 26;
            for (const tube of [0, 1]) {
                const tx = x + (tube ? 9 : 4);
                const rgb = color(row, tube);
                dot(g, tx, y + row, `rgb(${rgb})`, 3);
                dot(g, tx + 1, y + row, spark < 3 ? "#ffffff" : "rgba(255, 255, 255, 0.62)");
                dot(g, x + 7 + tube, y + row, `rgba(${rgb}, 0.4)`);
            }
        }
        // the polished floor mirrors the foot of the bar, broken into scanlines
        for (let row = 0; row < 6; row++) {
            for (const tube of [0, 1]) dot(g, x + (tube ? 9 : 4) - (row > 3 ? 1 : 0), y + 36 + row, `rgba(${color(29 - row, tube)}, ${0.85 - row * 0.13})`, row > 3 ? 5 : 3);
        }
        for (const tube of [0, 1]) dot(g, x + (tube ? 8 : 3), y + 33, `rgba(${color(29, tube)}, 0.8)`, 5);
    });
}

/** How far down the tank each of the two jellyfish is: they pass each other on the way. */
export const jellyDepth = (tick: number, which: 0 | 1) => drift(tick, which ? 44 : 36, 13, which ? 22 : 0);

const JELLIES = [
    { x: 3, bell: "#5dffe0", rim: "#d8fff6", dark: "#1fb9b4", trail: "rgba(120, 255, 230, 0.75)" },
    { x: 9, bell: "#ff9cf0", rim: "#ffe6fb", dark: "#b05ee0", trail: "rgba(255, 170, 245, 0.75)" },
] as const;

/** A column of deep sea with two jellyfish drifting in it. */
function jellyfishTank(line: string): ItemSprite {
    const p = footing(18, 42, 2);
    p.box(1, 34, 16, 7, BODY, line).rect(2, 35, 14, 1, EDGE).rect(2, 36, 14, 1, LIT).rect(2, 39, 14, 1, INK);
    p.box(2, 4, 14, 31, "#0b2f5c", line);
    p.box(1, 1, 16, 5, BODY, line).rect(2, 2, 14, 1, LIT).rect(2, 2, 5, 1, EDGE);
    return live(p, (g, x, y, tick) => {
        // lit from below and above, darkest halfway down
        const water = ["#1fa7b8", "#14809f", "#0e5c88", "#0b4474", "#0a3565", "#0b4474", "#0e5c88", "#14809f", "#21b3bd"];
        water.forEach((c, i) => dot(g, x + 3, y + 6 + i * 3, c, 12, i === 8 ? 4 : 3));
        for (let i = 0; i < 3; i++) dot(g, x + 4 + ((i * 4 + Math.floor(tick / 6)) % 10), y + 6, "rgba(190, 255, 245, 0.7)", 2);
        for (let i = 0; i < 4; i++) {
            const age = (tick + i * 9) % 26;
            dot(g, x + 4 + Math.floor(noise(i, Math.floor((tick + i * 9) / 26)) * 10), y + 32 - age, "rgba(200, 255, 250, 0.65)");
        }
        JELLIES.forEach((j, which) => {
            const jx = x + j.x;
            const top = y + 7 + jellyDepth(tick, which as 0 | 1);
            // the bell squeezes shut and opens again as it swims
            const open = (tick + which * 3) % 6 < 4;
            dot(g, jx + 1, top, j.rim, 4);
            dot(g, jx, top + 1, j.bell, 6, 3);
            dot(g, jx + 1, top + 1, "#ffffff", 2);
            dot(g, jx + 1, top + 3, j.dark, 4);
            if (open) dot(g, jx, top + 4, j.rim, 6);
            else dot(g, jx + 1, top + 4, j.rim, 4);
            for (let leg = 0; leg < 3; leg++)
                for (let k = 0; k < 6 - (leg % 2); k++) {
                    const sway = Math.round(Math.sin(k * 0.9 + tick * 0.6 + leg) * 0.6);
                    dot(g, jx + Math.min(5, Math.max(0, leg * 2 + (leg === 2 ? 1 : 0) + sway)), top + 5 + k, j.trail);
                }
        });
        dot(g, x + 3, y + 7, "rgba(255, 255, 255, 0.55)", 1, 18);
        dot(g, x + 14, y + 20, "rgba(170, 255, 245, 0.4)", 1, 11);
        dot(g, x + 3, y + 35, "rgba(120, 255, 230, 0.75)", 12);
    }, -1);
}

export const auraLampArt = (line: string): Record<AuraLampKind, ItemSprite> => ({
    plasma_orb: plasmaOrb(line),
    sunset_lamp: sunsetLamp(line),
    crystal_obelisk: crystalObelisk(line),
    neon_pillar: neonPillar(line),
    jellyfish_lamp: jellyfishTank(line),
});
