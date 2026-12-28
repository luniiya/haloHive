// The CEO command desk both styles share, from a small ink set: a bowed obsidian desk with a walnut front, gold and
// neon trim, three glass screens (a low curved ultrawide between two upright wings), a hologram and an espresso.
// Its glass shows the work from both sides, and the light under it never goes out.
// Like every desk it is drawn WITHOUT a chair: the kit adds the picked one as the `back` layer (see docs/office-packs.md).

import { Painter } from "./paint";
import type { DeskActivity, ItemSprite } from "./styles/types";

export type CeoInk = {
    /** Matte desk top, from its lit back edge to the shade under its front lip. */
    topLit: string;
    top: string;
    topDark: string;
    /** The front: dark wings around a walnut middle. */
    body: string;
    bodyLit: string;
    bodyDark: string;
    walnut: string;
    walnutLit: string;
    walnutDark: string;
    gold: string;
    goldLit: string;
    goldDark: string;
    bezel: string;
    bezelLit: string;
    glass: string;
    glassLit: string;
    neon: string;
    neonDim: string;
    code: readonly [string, string, string, string];
    cup: string;
    cupDark: string;
};

export const CEO_PIXEL: CeoInk = {
    topLit: "#4b5266", top: "#30364a", topDark: "#232838", body: "#262b3b", bodyLit: "#363d52", bodyDark: "#171a26",
    walnut: "#74452c", walnutLit: "#925c3b", walnutDark: "#50301f", gold: "#d9a63c", goldLit: "#ffe08c", goldDark: "#94681f",
    bezel: "#11141e", bezelLit: "#59637c", glass: "#0f1b2d", glassLit: "#1c3148", neon: "#3fe6ff", neonDim: "#1f7f9c",
    code: ["#58e6ff", "#ffcf5c", "#ff6fae", "#6ff0a0"], cup: "#fbf6ec", cupDark: "#c9bfae",
};

export const CEO_PASTEL: CeoInk = {
    topLit: "#8a76ac", top: "#65528a", topDark: "#4e3d70", body: "#574678", bodyLit: "#715d96", bodyDark: "#3b2d57",
    walnut: "#b57a6d", walnutLit: "#d39a88", walnutDark: "#8b574f", gold: "#f2bf55", goldLit: "#fff0b5", goldDark: "#b88424",
    bezel: "#3b2d57", bezelLit: "#a590c9", glass: "#33284f", glassLit: "#4b3d70", neon: "#7defff", neonDim: "#5a9fc4",
    code: ["#8df0ff", "#ffe08a", "#ff9ec7", "#a4f0bb"], cup: "#fffafd", cupDark: "#e3c8dc",
};

export const CEO_W = 48;
export const CEO_H = 44;
const MID = (CEO_W - 1) / 2;

/** How far the front bows out toward us at a column: nothing at the rounded ends, 3 rows in the middle. */
export const bowAt = (x: number): number => Math.round(3 * (1 - (Math.abs(x - MID) / MID) ** 2.4));

type Screen = { x: number; y: number; w: number; h: number; /** Rows a column is raised: the screens wrap around the seat. */ lift: (i: number) => number };
/** The glass of each screen, without its bezel. Low enough in the middle to leave the face of who sits there free. */
export const SCREENS: { main: Screen; left: Screen; right: Screen } = {
    main: { x: 12, y: 27, w: 24, h: 6, lift: (i) => (i < 2 || i > 21 ? 2 : i < 6 || i > 17 ? 1 : 0) },
    left: { x: 2, y: 10, w: 7, h: 16, lift: (i) => (i < 2 ? 2 : i < 5 ? 1 : 0) },
    right: { x: 39, y: 10, w: 7, h: 16, lift: (i) => (i > 4 ? 2 : i > 1 ? 1 : 0) },
};
const ORB = { x: 5, y: 31 };
const CUP = { x: 42, y: 30 };

type Put = (x: number, y: number, w: number, h: number, color: string) => void;

/** Fills a rect of a screen's own pixels, following its curve and never leaving its glass. */
function onScreen(put: Put, s: Screen) {
    return (x: number, y: number, w: number, h: number, color: string) => {
        const y1 = Math.min(s.h, y + h);
        const y0 = Math.max(0, y);
        if (y1 > y0) for (let i = Math.max(0, x); i < Math.min(s.w, x + w); i++) put(s.x + i, s.y + y0 - s.lift(i), 1, y1 - y0, color);
    };
}

/** Indent, length and color of the lines of code scrolling by. */
const CODE: readonly (readonly [number, number, number])[] = [[0, 4, 0], [1, 3, 1], [1, 5, 3], [2, 3, 2], [1, 2, 0], [0, 3, 1], [0, 0, 0], [0, 5, 2], [1, 4, 0], [2, 2, 3], [0, 2, 1]];
const wave = (i: number, t: number) => Math.sin(i * 0.9 + t * 0.55) + Math.sin(i * 0.37 - t * 0.31);

function drawGlass(put: Put, ink: CeoInk) {
    for (const s of Object.values(SCREENS)) {
        const glass = onScreen(put, s);
        glass(0, 0, s.w, s.h, ink.glass);
        glass(0, 0, s.w, 1, ink.glassLit);
    }
}

function drawScreens(put: Put, ink: CeoInk, t: number) {
    // left wing: code
    const code = onScreen(put, SCREENS.left);
    for (let row = 0; row < 8; row++) {
        const [indent, len, color] = CODE[(row + Math.floor(t / 2)) % CODE.length]!;
        code(1 + indent, 1 + row * 2, Math.min(len, 5 - indent), 1, ink.code[color]!);
    }
    // the ultrawide: load bars, a rising line, status blocks
    const main = onScreen(put, SCREENS.main);
    for (let i = 0; i < 5; i++) {
        const h = Math.max(1, Math.min(5, Math.round(3 + wave(i * 2, t) * 1.3)));
        main(1 + i * 2, 6 - h, 1, h, ink.code[0]);
        main(1 + i * 2, 6 - h, 1, 1, ink.goldLit);
    }
    for (let i = 0; i < 8; i++) main(12 + i, Math.max(0, Math.min(5, Math.round(4 - i * 0.35 + wave(i, t) * 0.8))), 1, 1, ink.code[3]);
    for (let i = 0; i < 3; i++) main(21, i * 2, (i + Math.floor(t / 3)) % 3 ? 2 : 1, 1, ink.code[(i + 1) % 4]!);
    // right wing: a gauge over sliding meters
    const side = onScreen(put, SCREENS.right);
    side(2, 1, 3, 1, ink.gold);
    side(1, 2, 1, 3, ink.gold);
    side(5, 2, 1, 3, Math.floor(t / 2) % 4 ? ink.gold : ink.goldLit);
    side(2, 5, 3, 1, ink.gold);
    side(3, 3, 1, 1, ink.goldLit);
    for (let i = 0; i < 4; i++) side(1, 8 + i * 2, Math.max(1, Math.min(5, Math.round(3 + wave(i * 3, t)))), 1, ink.code[(i + 2) % 4]!);
}

function drawScreen(p: Painter, ink: CeoInk, s: Screen) {
    for (let i = -1; i <= s.w; i++) {
        const y = s.y - s.lift(Math.max(0, Math.min(s.w - 1, i)));
        const edge = i < 0 || i === s.w;
        p.rect(s.x + i, y - 1 + (edge ? 1 : 0), 1, s.h + 2 - (edge ? 2 : 0), ink.bezel);
        if (edge) continue;
        p.rect(s.x + i, y - 1, 1, 1, ink.bezelLit);
    }
}

export function ceoDeskArt(ink: CeoInk, night: boolean): ItemSprite {
    const p = new Painter(CEO_W, CEO_H);
    // the shade on the floor, following the bow
    for (let x = 1; x < CEO_W; x++) p.rect(x, 38 + bowAt(x), 1, 3, "rgba(20, 16, 30, 0.2)");
    for (let x = 0; x < CEO_W; x++) {
        const bow = bowAt(x);
        const end = x === 0 || x === CEO_W - 1;
        const middle = x >= 14 && x <= 33;
        const lip = 33 + bow;
        // top: lit along the back, darker toward the lip
        p.rect(x, 26 + (end ? 1 : 0), 1, lip - 26 - (end ? 1 : 0), ink.top);
        p.rect(x, 26 + (end ? 1 : 0), 1, 1, ink.topLit).rect(x, lip - 1, 1, 1, ink.topDark);
        // brushed gold lip
        p.rect(x, lip, 1, 1, end ? ink.goldDark : (x > 5 && x < 17) || (x > 27 && x < 31) ? ink.goldLit : ink.gold);
        if (end) continue;
        // front: a shaded band under the lip, the panel, a gold foot line and the slot the light sits in
        p.rect(x, lip + 1, 1, 5, middle ? ink.walnut : ink.body).rect(x, lip + 1, 1, 1, middle ? ink.walnutDark : ink.bodyDark);
        if (x > 1 && x < CEO_W - 2) p.rect(x, lip + 6, 1, 1, ink.neonDim);
        if (x > 2 && x < CEO_W - 3) p.rect(x, lip + 7, 1, 1, ink.bodyDark);
    }
    // walnut grain and the wings' lit edges
    for (const [x, y, w] of [[16, 2, 5], [26, 3, 6], [17, 5, 4], [27, 5, 3]] as const) for (let i = x; i < x + w; i++) p.px(i, 33 + bowAt(i) + y, ink.walnutLit);
    for (const x of [14, 33]) p.rect(x, 34 + bowAt(x), 1, 5, ink.goldDark);
    for (const x of [2, 35]) p.rect(x, 35 + bowAt(x), 1, 4, ink.bodyLit);
    for (const x of [8, 40]) p.rect(x, 35 + bowAt(x), 1, 4, ink.bodyDark);
    // a crown on the middle panel
    for (const x of [20, 26]) p.rect(x, 38, 2, 1, ink.goldLit).px(x === 20 ? 20 : 27, 37, ink.goldLit);
    p.rect(23, 37, 2, 2, ink.goldLit).rect(20, 39, 8, 1, ink.goldLit).rect(20, 40, 8, 1, ink.gold);

    // the wings stand on slim gold arms
    for (const x of [7, 39]) p.rect(x, 26, 2, 3, ink.goldDark).rect(x, 26, 1, 3, ink.gold).rect(x - 1, 29, 4, 1, ink.topDark);
    drawScreen(p, ink, SCREENS.left);
    drawScreen(p, ink, SCREENS.right);
    p.rect(20, 34, 8, 1, ink.topDark);
    drawScreen(p, ink, SCREENS.main);
    const paint: Put = (x, y, w, h, color) => void p.rect(x, y, w, h, color);
    drawGlass(paint, ink);
    drawScreens(paint, ink, 0);
    // the hologram's puck, the espresso on its saucer
    p.rect(ORB.x - 1, ORB.y + 3, 5, 1, ink.goldDark).rect(ORB.x, ORB.y + 2, 3, 1, ink.gold);
    p.rect(CUP.x, CUP.y, 4, 3, ink.cup).rect(CUP.x, CUP.y, 4, 1, ink.walnutDark).px(CUP.x + 3, CUP.y + 2, ink.cupDark).px(CUP.x + 4, CUP.y + 1, ink.cupDark).rect(CUP.x - 1, CUP.y + 3, 6, 1, ink.cupDark);

    return { ...p.done(), live: true, overlay: (g, x, y, tick, act) => drawLive(g, x, y, tick, act, ink, night) };
}

function drawLive(g: CanvasRenderingContext2D, x: number, y: number, tick: number, act: DeskActivity, ink: CeoInk, night: boolean) {
    const put: Put = (px, py, w, h, color) => {
        g.fillStyle = color;
        g.fillRect(x + px, y + py, w, h);
    };
    const on = act !== "empty";
    const base = g.globalAlpha;
    const at = (alpha: number, draw: () => void) => {
        g.globalAlpha = base * alpha;
        draw();
        g.globalAlpha = base;
    };
    // the strip under the desk and what it throws on the floor, breathing slowly
    const breath = 0.85 + 0.15 * Math.sin(tick / 5);
    const strength = (night ? 1 : 0.6) * (on ? 1 : 0.6) * breath;
    for (let i = 2; i < CEO_W - 2; i++) {
        const foot = 39 + bowAt(i);
        at(strength, () => put(i, foot, 1, 1, ink.neon));
        for (const [d, a] of [[1, 0.42], [2, 0.22]] as const) if (foot + d < CEO_H) at(strength * a, () => put(i, foot + d, 1, 1, ink.neon));
    }
    if (night) {
        // the trim still catches the light once the room is dark
        at(0.55, () => {
            for (let i = 1; i < CEO_W - 1; i++) put(i, 33 + bowAt(i), 1, 1, ink.gold);
        });
    }
    // the hologram: a small globe with a moon going around it
    const bob = Math.floor(tick / 4) % 2;
    const oy = ORB.y - 4 - bob;
    at(on ? 0.95 : 0.5, () => {
        put(ORB.x, oy, 3, 5, ink.neonDim);
        put(ORB.x - 1, oy + 1, 5, 3, ink.neonDim);
        put(ORB.x, oy + 1, 3, 3, ink.neon);
        put(ORB.x, oy + 1, 1, 1, "#ffffff");
        const [mx, my] = ([[-2, 2], [0, 3], [2, 3], [4, 2]] as const)[Math.floor(tick / 2) % 4]!;
        put(ORB.x + mx, oy + my, 1, 1, ink.goldLit);
    });
    // nobody there: the screens dim; asleep at the desk they idle along; at work they race
    drawGlass(put, ink);
    if (!on) return at(0.25, () => drawScreens(put, ink, 0));
    at(act === "working" ? 1 : 0.7, () => drawScreens(put, ink, act === "working" ? tick : Math.floor(tick / 6)));
    if (act === "working") at(0.7, () => put(CUP.x + 1 + (tick % 4 < 2 ? 0 : 1), CUP.y - 2 - (tick % 3), 1, 2, "#ffffff"));
}
