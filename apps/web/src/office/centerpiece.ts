// The 2x2 centerpiece: one spot in the office that changes with what is being celebrated.

import { SEAL, SEAL_INK } from "./gardenModel";
import { Painter } from "./paint";
import type { Season } from "./seasonModel";
import type { ItemSprite } from "./styles/types";

const LINE = "#3a2c4f";
const SHADOW = "rgba(20, 16, 30, 0.16)";

const DARK = "rgba(54, 18, 68, 0.22)";
const LIGHT = "rgba(255, 255, 255, 0.42)";

function ground(p: Painter, x: number, width: number) {
    p.rect(x, p.h - 4, width, 3, "rgba(20, 16, 30, 0.09)")
        .rect(x + 3, p.h - 1, width - 5, 1, "rgba(20, 16, 30, 0.08)")
        .rect(x + 2, p.h - 3, width - 3, 2, SHADOW);
}

/** Build a rounded lobe from horizontal slices, with a bright shoulder and a shaded underside. */
function lobe(p: Painter, cx: number, cy: number, rx: number, ry: number, fill: string, line: string) {
    for (let y = -ry; y <= ry; y++) {
        const half = Math.round(rx * Math.sqrt(1 - (y / (ry + 0.35)) ** 2));
        const left = cx - half;
        p.rect(left, cy + y, half * 2, 1, line);
        if (Math.abs(y) === ry || half < 2) continue;
        p.rect(left + 1, cy + y, half * 2 - 2, 1, fill);
        const shade = y > ry * 0.58 ? half * 2 - 2 : Math.max(1, Math.floor(half / 3));
        p.rect(cx + half - 1 - shade, cy + y, shade, 1, DARK);
        if (y < 0) p.rect(left + 1, cy + y, y < -ry * 0.55 ? half : 1, 1, LIGHT);
    }
}

/** Little lamps taking turns. */
const twinkle = (spots: readonly (readonly [number, number])[]): ItemSprite["overlay"] => (g, x, y, tick) => {
    spots.forEach(([dx, dy], i) => {
        g.fillStyle = (i + Math.floor(tick / 4)) % 3 ? "#ffd56b" : "#ffffff";
        g.fillRect(x + dx, y + dy, 2, 2);
    });
};

function tree(): ItemSprite {
    const p = new Painter(32, 46);
    ground(p, 2, 30);
    p.box(12, 34, 8, 10, "#9a6a44", LINE).rect(17, 35, 2, 8, DARK).rect(13, 36, 1, 6, LIGHT);
    for (const [top, rows, base] of [[22, 16, 14], [14, 14, 11], [6, 13, 8]] as const) {
        for (let y = 0; y < rows; y++) {
            const half = Math.round((base * (y + 2)) / (rows + 1));
            const left = 16 - half;
            p.rect(left - 1, top + y, half * 2 + 2, 1, "#194954");
            p.rect(left, top + y, half * 2, 1, y < rows - 3 ? "#32a370" : "#22765b");
            p.rect(16 + Math.floor(half / 2), top + y, Math.ceil(half / 2), 1, DARK);
            if (y < rows - 2) p.rect(left, top + y, Math.ceil(half / 2), 1, "#70d591");
        }
        // Scalloped tips cast onto the tier below.
        for (let x = 16 - base + 2; x < 16 + base; x += 4) {
            p.rect(x - 1, top + rows, 3, 1, "#194954").px(x, top + rows - 1, "#32a370");
            p.rect(x - 1, top + rows - 4, 2, 1, "#70d591").px(x, top + rows - 3, "#70d591");
        }
    }
    p.rect(15, 1, 2, 7, "#ffd56b").rect(12, 3, 8, 2, "#ffd56b").rect(14, 2, 4, 4, "#fff2b0");
    for (const [x, y, c] of [[13, 13, "#ff5f7a"], [19, 17, "#8fd0ff"], [10, 22, "#ffd56b"], [17, 24, "#ff9ec7"], [22, 29, "#ff5f7a"], [8, 31, "#8fd0ff"], [15, 33, "#ffd56b"]] as const) p.rect(x, y + 1, 3, 3, DARK).rect(x, y, 3, 3, c).px(x, y, "#ffffff");
    // presents leaning against the trunk
    for (const [x, color, ribbon] of [[2, "#ff5f7a", "#ffd56b"], [21, "#8fd0ff", "#ffffff"]] as const) {
        p.box(x, 36, 9, 8, color, LINE).rect(x + 1, 37, 7, 2, LIGHT).rect(x + 6, 39, 2, 4, DARK);
        p.rect(x + 4, 36, 1, 7, ribbon).rect(x + 1, 40, 7, 1, ribbon);
        p.rect(x + 2, 35, 2, 2, ribbon).rect(x + 5, 35, 2, 2, ribbon);
    }
    return { ...p.done(), live: true, overlay: twinkle([[16, 11], [12, 18], [20, 22], [14, 28], [23, 34], [8, 27]]) };
}

function pumpkin(): ItemSprite {
    const p = new Painter(32, 34);
    ground(p, 2, 30);
    lobe(p, 16, 20, 16, 12, "#ed742c", LINE);
    lobe(p, 16, 19, 12, 12, "#ff9434", "#b54b37");
    lobe(p, 16, 20, 7, 12, "#ffac57", "#d96729");
    p.rect(12, 10, 9, 1, DARK);
    p.box(14, 2, 5, 9, "#5a8f4a", LINE).rect(18, 2, 4, 4, LINE).rect(17, 3, 4, 2, "#78b956");
    p.rect(15, 4, 1, 5, LIGHT).rect(17, 6, 1, 4, DARK);
    // the face
    for (const [x, w] of [[8, 5], [19, 5]] as const) for (let i = 0; i < 3; i++) p.rect(x + i, 18 - i, w - i * 2, 1, LINE);
    p.rect(7, 23, 18, 2, LINE).rect(9, 25, 14, 2, LINE).rect(12, 23, 2, 2, "#ff9a3c").rect(19, 23, 2, 2, "#ff9a3c").rect(15, 25, 2, 2, "#ff9a3c");
    return {
        ...p.done(),
        live: true,
        // a candle flickering inside
        overlay: (g, x, y, tick) => {
            g.fillStyle = tick % 5 ? "#ffd56b" : "#fff2b0";
            for (const [dx, dy, w] of [[9, 18, 3], [20, 18, 3], [9, 23, 3], [15, 23, 3], [21, 23, 2], [11, 25, 3], [18, 25, 3]] as const) g.fillRect(x + dx, y + dy, w, 1);
        },
    };
}

const DIGITS: Record<string, readonly string[]> = {
    "0": ["###", "#.#", "#.#", "#.#", "###"], "1": ["##.", ".#.", ".#.", ".#.", "###"], "2": ["###", "..#", "###", "#..", "###"], "3": ["###", "..#", "###", "..#", "###"], "4": ["#.#", "#.#", "###", "..#", "..#"],
    "5": ["###", "#..", "###", "..#", "###"], "6": ["###", "#..", "###", "#.#", "###"], "7": ["###", "..#", "..#", "..#", "..#"], "8": ["###", "#.#", "###", "#.#", "###"], "9": ["###", "#.#", "###", "..#", "###"],
};

/** Gold balloons spelling the year being rung in. */
function yearBalloons(year: number): ItemSprite {
    const p = new Painter(32, 40);
    ground(p, 9, 16);
    p.box(10, 32, 12, 6, "#ff9ec7", LINE).rect(11, 33, 10, 2, LIGHT).rect(19, 35, 2, 2, DARK);
    p.rect(15, 33, 2, 4, "#ffd56b");
    [...String(year)].forEach((digit, i) => {
        const x = 1 + i * 8;
        const y = i % 2 ? 4 : 8;
        // its string down to the weight
        const knot = x + (digit === "7" ? 5 : 3);
        const length = 33 - y - 10;
        for (let s = 0; s <= length; s++) p.px(Math.round(knot + ((16 - knot) * s) / length), y + 10 + s, "#a17cc8");
        const cells = DIGITS[digit]!.flatMap((row, r) => [...row].flatMap((c, col) => (c === "#" ? [[x + col * 2, y + r * 2] as const] : [])));
        for (const [cx, cy] of cells) p.rect(cx - 1, cy - 1, 4, 4, LINE);
        for (const [cx, cy] of cells) p.rect(cx, cy + 1, 2, 2, "#bd6229");
        for (const [cx, cy] of cells) p.rect(cx, cy, 2, 2, "#ffd56b").px(cx, cy, "#fff4b8");
        p.rect(knot - 1, y + 11, 2, 1, "#ea8b32");
        p.px(cells[0]![0] + 1, cells[0]![1], "#fff2b0");
    });
    return { ...p.done(), live: true, overlay: twinkle([[3, 2], [26, 1], [15, 25]]) };
}

function rainbowArch(): ItemSprite {
    const p = new Painter(32, 34);
    for (const x of [1, 19]) ground(p, x, 13);
    // Nested solid arcs prevent gaps on the steep sides of the arch.
    const bands = [LINE, "#ff5f7a", "#ff9a3c", "#ffd56b", "#4fbf7f", "#5aa8ff", "#8a63d8", LINE];
    for (let x = 0; x < 32; x++) {
        const dx = x - 15.5;
        let bottom = Math.abs(dx) < 2 ? Math.round(19 - Math.sqrt(4 - dx * dx)) : 29;
        for (let i = bands.length - 1; i >= 0; i--) {
            const r = i === 0 ? 16 : 17 - i * 2;
            if (Math.abs(dx) >= r) continue;
            const y = Math.round(19 - Math.sqrt(r * r - dx * dx));
            p.rect(x, y, 1, bottom - y, bands[i]!);
            if (i === 1 && x < 21) p.px(x, y, LIGHT);
            bottom = y;
        }
        if (x > 25) p.rect(x, bottom + 1, 1, 27 - bottom, DARK);
    }
    for (const x of [0, 18]) {
        lobe(p, x + 7, 27, 5, 5, "#edf5ff", "#967ecc");
        lobe(p, x + 4, 29, 4, 3, "#ffffff", "#967ecc");
        lobe(p, x + 10, 29, 4, 3, "#ffffff", "#967ecc");
    }
    return p.done();
}

function blossomTree(): ItemSprite {
    const p = new Painter(32, 42);
    ground(p, 6, 22);
    p.box(9, 32, 15, 8, "#e0507a", LINE).rect(19, 33, 4, 6, DARK).rect(11, 35, 2, 3, LIGHT);
    p.box(7, 30, 19, 5, "#ff92ae", LINE).rect(9, 31, 15, 2, "#683d49").rect(8, 33, 13, 1, "#ffd4d8");
    p.box(14, 19, 5, 14, "#9a6a44", LINE).rect(15, 21, 1, 10, LIGHT).rect(17, 21, 1, 11, DARK);
    for (let i = 0; i < 6; i++) {
        p.rect(9 + i, 21 + i, 3, 2, "#784649").rect(21 - i, 20 + i, 3, 2, "#784649");
    }
    for (const [x, y, r] of [[9, 15, 8], [23, 14, 8], [16, 8, 8], [7, 12, 6], [24, 11, 6], [16, 16, 8]] as const) {
        lobe(p, x, y, r, r - 1, "#ffc2d8", "#bd5686");
        p.rect(x - 3, y + 2, 3, 1, "#ff94bd").px(x + 2, y - 2, "#fff2f8");
    }
    p.rect(5, 25, 2, 1, "#ff97bf").rect(24, 27, 2, 2, "#ffaacd").px(27, 23, "#ff97bf");
    for (const [x, y] of [[6, 10], [11, 15], [15, 5], [19, 9], [24, 14], [14, 18], [22, 7]] as const) p.rect(x, y, 2, 2, "#ffffff").rect(x + 2, y + 2, 1, 1, "#ff7fae");
    return p.done();
}

/** The rest of the year: a big seal plush on its pillow. */
export function sealPlush(): ItemSprite {
    const p = new Painter(32, 24);
    ground(p, 1, 31);
    p.map(1, 3, SEAL, {
        ...SEAL_INK,
        S: "#c6c7ea",
        W: (x, y) => y >= 10 || x > 22 ? "#dfe6ff" : y >= 8 || x > 20 ? "#eff4ff" : SEAL_INK.W,
        K: (x, y) => y >= 16 || x >= 25 ? "#da82af" : y >= 15 || x >= 22 ? "#efa2c6" : SEAL_INK.K,
    });
    p.rect(3, 15, 12, 1, LIGHT).rect(7, 16, 14, 1, "#fff1fb");
    return p.done();
}

/** What stands there during `season`; null = the plush. `year` = the one being rung in. */
export function seasonPiece(season: Season, year: number): ItemSprite | null {
    switch (season) {
        case "xmas":
            return tree();
        case "halloween":
            return pumpkin();
        case "newyear":
            return yearBalloons(year);
        case "pride":
            return rainbowArch();
        case "hinamatsuri":
            return blossomTree();
        default:
            return null;
    }
}
