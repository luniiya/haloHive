// The kitchen both styles share: modular counters that join up under one quartz top, what stands on them, and the tall
// machines beside them. No outlines: every shape is a bright top, a lighter front and a darker right side. `overlay`
// brings a machine alive while someone uses it.

import type { CounterEdges } from "./counterModel";
import { COUNTER_FINISHES, type CounterFinish } from "./officeModel";
import { Painter, type Sprite } from "./paint";
import type { ItemSprite } from "./styles/types";

type Front = { front: string; hi: string; shade: string; seam: string; side: string; grain?: string };
export type KitchenInk = {
    /** Stone top, its lit back edge, its veins, and the two rows of its front lip. */
    quartz: string;
    quartzHi: string;
    vein: string;
    lip: string;
    lipDark: string;
    kick: string;
    fronts: Record<CounterFinish, Front>;
    /** White enamel, light to dark. */
    white: string;
    whiteMid: string;
    whiteShade: string;
    whiteDeep: string;
    /** Brushed steel, light to dark. */
    steelHi: string;
    steel: string;
    steelMid: string;
    steelDark: string;
    /** Charcoal plastic and dark glass. */
    char: string;
    charHi: string;
    charDark: string;
    /** The vending machine's enamel, light to dark. */
    red: string;
    redHi: string;
    redShade: string;
    redDeep: string;
    oak: string;
    oakHi: string;
    oakShade: string;
    cyan: string;
    amber: string;
    shadow: string;
};

export const KITCHEN_PIXEL: KitchenInk = {
    quartz: "#edf0f5", quartzHi: "#ffffff", vein: "#d9dfe8", lip: "#c9d1dd", lipDark: "#9aa6ba", kick: "#262c3a",
    fronts: {
        white: { front: "#dde2ea", hi: "#f3f5f9", shade: "#c3ccd8", seam: "#a3aec0", side: "#a9b4c5" },
        slate: { front: "#64728a", hi: "#7d8ba3", shade: "#54617a", seam: "#414c62", side: "#465168" },
        oak: { front: "#cfa473", hi: "#e6c397", shade: "#b98b5b", seam: "#96693f", side: "#9d7146", grain: "#c29565" },
    },
    white: "#f7f9fc", whiteMid: "#e2e7ee", whiteShade: "#c2cbd8", whiteDeep: "#98a4b8",
    steelHi: "#f4f7fb", steel: "#cbd3df", steelMid: "#9da9bb", steelDark: "#6b778c",
    char: "#3b4356", charHi: "#566078", charDark: "#232937",
    red: "#e8434f", redHi: "#ff8a80", redShade: "#bf2f43", redDeep: "#8f2238",
    oak: "#cfa473", oakHi: "#e6c397", oakShade: "#a87a4c",
    cyan: "#6ff0ff", amber: "#ffb648", shadow: "rgba(18, 22, 40, 0.28)",
};

export const KITCHEN_PASTEL: KitchenInk = {
    quartz: "#fdf6ff", quartzHi: "#ffffff", vein: "#eee0fa", lip: "#dccdf0", lipDark: "#b3a0d8", kick: "#5c4f86",
    fronts: {
        white: { front: "#f1e8fc", hi: "#ffffff", shade: "#dacbef", seam: "#baa7db", side: "#c0afe0" },
        slate: { front: "#8b84ba", hi: "#a7a0d0", shade: "#7870a8", seam: "#605790", side: "#665d98" },
        oak: { front: "#f4d0ab", hi: "#ffe6cb", shade: "#e2b68d", seam: "#c4926b", side: "#cd9d76", grain: "#ebc299" },
    },
    white: "#ffffff", whiteMid: "#f4ebfd", whiteShade: "#dccef1", whiteDeep: "#b4a2d8",
    steelHi: "#ffffff", steel: "#e2dbf3", steelMid: "#bdb2dd", steelDark: "#8e80b9",
    char: "#62558a", charHi: "#8073ab", charDark: "#453a69",
    red: "#ff7f9e", redHi: "#ffc0d0", redShade: "#e56088", redDeep: "#b84472",
    oak: "#f4d0ab", oakHi: "#ffe6cb", oakShade: "#cd9d76",
    cyan: "#8ff0ff", amber: "#ffc46b", shadow: "rgba(70, 50, 120, 0.24)",
};

export type TileInk = { tile: string; alt: string; hi: string; grout: string };
export const PIXEL_TILES: Record<"light" | "dark", TileInk> = {
    light: { tile: "#626c80", alt: "#5b6578", hi: "#6e788d", grout: "#747e92" },
    dark: { tile: "#353c4c", alt: "#303747", hi: "#3e4658", grout: "#414a5c" },
};
export const PASTEL_TILES: TileInk = { tile: "#a9a3d2", alt: "#a19bcc", hi: "#b6b0dc", grout: "#bdb8e0" };

/** One large ceramic floor tile: a fine pale joint, a lit edge and a few specks. */
export function kitchenTile(ink: TileInk, alt: boolean): Sprite {
    const base = alt ? ink.alt : ink.tile;
    const p = new Painter(16, 16).rect(0, 0, 16, 16, ink.grout).rect(0, 0, 15, 15, base).rect(0, 0, 15, 1, ink.hi);
    for (const [x, y] of alt ? [[3, 5], [10, 11]] : [[11, 4], [5, 10]]) p.px(x!, y!, ink.hi);
    return p.done();
}

// A counter, from its back edge down: 6 rows of quartz, 2 of its lip, 1 of shadow gap (the handle), 7 of front, 2 of
// toe kick. Every module uses the same rows, which is what makes them meet.
const DEPTH = 6;
const COUNTER_H = 18;
/** The floor shadow runs this far onto the tile in front. */
const SPILL = 2;

function counterTop(p: Painter, y: number, w: number, ink: KitchenInk, e: CounterEdges) {
    p.rect(0, y, w, DEPTH, ink.quartz);
    if (!e.above) p.rect(0, y, w, 1, ink.quartzHi);
    for (let x = 3; x < w; x += 16) p.rect(x, y + 2, 3, 1, ink.vein).rect(x + 3, y + 3, 4, 1, ink.vein).px(x + 7, y + 4, ink.vein);
    p.rect(0, y + DEPTH, w, 1, ink.lip).rect(0, y + DEPTH + 1, w, 1, ink.lipDark);
    if (!e.left) p.rect(0, y + 1, 1, DEPTH, ink.quartzHi);
    if (!e.right) p.rect(w - 1, y + 1, 1, DEPTH - 1, ink.lip);
}

function front(p: Painter, x: number, y: number, w: number, f: Front) {
    p.rect(x, y, w, 7, f.front).rect(x, y, w, 1, f.hi).rect(x, y + 6, w, 1, f.shade);
    if (f.grain) p.rect(x + 2, y + 2, 5, 1, f.grain).rect(x + w - 8, y + 4, 5, 1, f.grain).px(x + 3, y + 5, f.grain);
}

function module(ink: KitchenInk, finish: CounterFinish, e: CounterEdges): ItemSprite {
    const p = new Painter(16, COUNTER_H + SPILL);
    const f = ink.fronts[finish];
    counterTop(p, 0, 16, ink, e);
    if (e.below) {
        // the next counter forward takes over: nothing but stone in between
        p.rect(0, DEPTH, 16, COUNTER_H - DEPTH, ink.quartz).rect(6, 10, 4, 1, ink.vein).rect(10, 11, 3, 1, ink.vein);
        if (!e.left) p.rect(0, 1, 1, COUNTER_H - 1, ink.quartzHi);
        if (!e.right) p.rect(15, 1, 1, COUNTER_H - 1, ink.lip);
        return { ...p.done(), dy: SPILL };
    }
    p.rect(0, 8, 16, 1, f.seam).rect(5, 8, 6, 1, ink.steelHi);
    front(p, 0, 9, 16, f);
    p.rect(5, 9, 6, 1, ink.steelMid);
    p.rect(0, 16, 16, 2, ink.kick);
    if (e.right) p.rect(15, 9, 1, 7, f.seam);
    else p.rect(14, 8, 2, 8, f.side).g.clearRect(15, 16, 1, 2);
    if (!e.left) p.rect(0, 9, 1, 7, f.hi).g.clearRect(0, 16, 1, 2);
    p.rect(e.left ? 0 : 1, 18, e.right ? 16 : 15, 1, ink.shadow).rect(e.left ? 0 : 2, 19, e.right ? 16 : 13, 1, ink.shadow);
    return { ...p.done(), dy: SPILL };
}

const ALONE: CounterEdges = { left: false, right: false, above: false, below: false };

/** Draws each combination of joined sides once. */
function joining(draw: (e: CounterEdges) => ItemSprite): ItemSprite {
    const made = new Map<number, ItemSprite>();
    const connected = (e: CounterEdges) => {
        const key = Number(e.left) + 2 * Number(e.right) + 4 * Number(e.above) + 8 * Number(e.below);
        if (!made.has(key)) made.set(key, draw(e));
        return made.get(key)!;
    };
    return { ...connected(ALONE), connected };
}

export const counterArt = (ink: KitchenInk) =>
    Object.fromEntries(COUNTER_FINISHES.map((finish) => [finish, joining((e) => module(ink, finish, e))])) as Record<CounterFinish, ItemSprite>;

/** Letters of the pixel maps below. */
const letters = (i: KitchenInk): Record<string, string> => ({
    W: i.white, w: i.whiteMid, s: i.whiteShade, D: i.whiteDeep,
    H: i.steelHi, h: i.steel, m: i.steelMid, M: i.steelDark,
    k: i.char, K: i.charHi, x: i.charDark,
    r: i.red, R: i.redHi, q: i.redShade,
    o: i.oak, O: i.oakHi, u: i.oakShade,
    c: i.cyan, a: i.amber, "~": i.shadow,
    // coffee, crema, milk tea, pearls, crust
    b: "#5a3322", B: "#8a5232", t: "#e0b183", T: "#c98f60", p: "#3f2a35", y: "#f0b765", Y: "#ffd995", e: "#c47f3f",
    g: "rgba(190, 232, 250, 0.55)", G: "rgba(255, 255, 255, 0.85)", l: "#6fbf7a", L: "#4a9a63",
});

/** Something on a counter: its last row is its shadow on the quartz, near the front edge. */
function onCounter(map: readonly string[], ink: KitchenInk, overlay?: ItemSprite["overlay"], live = false): ItemSprite {
    const p = new Painter(16, map.length).map(0, 0, map, letters(ink));
    return { ...p.done(), dy: DEPTH - 1 - COUNTER_H, ...(overlay ? { overlay } : {}), ...(live ? { live } : {}) };
}

const steam = (g: CanvasRenderingContext2D, x: number, y: number, tick: number) => {
    g.fillStyle = "rgba(255, 255, 255, 0.75)";
    g.fillRect(x + (tick % 4 < 2 ? 0 : 1), y - (tick % 4), 1, 2);
};

function espresso(ink: KitchenInk): ItemSprite {
    return onCounter([
        "..WWs.WWs.WWs...",
        "..wsD.wsD.wsD...",
        ".HHHHHHHHHHHHh..",
        ".HhhhhhhhhhhhM..",
        ".hmmmmmmmmmmmM..",
        ".kKKKKKKKKKKkx..",
        ".kkWWkkcckkakx..",
        ".kkWrkkkkkkkkx..",
        ".hhhhhhhhhhhmM..",
        ".hMMkKKkMMMHMM..",
        ".hMMMkkxxxMhMM..",
        ".hMMMbMbMMMhMM..",
        ".hMWWWWWWMMHMM..",
        ".hMMWWWsMMMMMM..",
        ".HHHHHHHHHHHHm..",
        ".hMxMxMxMxMxhM..",
        "..~~~~~~~~~~~~~.",
    ], ink, (g, x, y, tick, act) => {
        if (act === "working" || (tick + x) % 24 < 4) steam(g, x + 5, y - 1, tick + x);
        if (act !== "working") return;
        g.fillStyle = "#8a5232";
        g.fillRect(x + 5, y + 11, 1, 1 + (tick % 2));
        g.fillRect(x + 7, y + 11, 1, 1 + ((tick + 1) % 2));
    }, true);
}

function coffee(ink: KitchenInk): ItemSprite {
    return onCounter([
        "...WWWWWWWWWs...",
        "...wwwwwwwwwD...",
        "...kKKKKKKKkx...",
        "...kKcccKKakx...",
        "...wwwwwwwwsD...",
        "...sDDkkkDDsD...",
        "...sDDxkxDDsD...",
        "...sDGggggGMM...",
        "...sDGgggggDM...",
        "...sDGBBBBbDM...",
        "...sDBbbbbbMM...",
        "...sDbbbbbbDD...",
        "...waaaaaaaws...",
        "...ssssssssDD...",
        "....~~~~~~~~~~..",
    ], ink, (g, x, y, tick, act) => {
        if (act === "working" || (tick + x) % 24 < 4) steam(g, x + 7, y, tick + x);
        if (act !== "working") return;
        g.fillStyle = "#8a5232";
        g.fillRect(x + 7, y + 7 + (tick % 2), 1, 2);
    }, true);
}

function boba(ink: KitchenInk): ItemSprite {
    return onCounter([
        ".....HHHHHm.....",
        "...rRRRRRRRrq...",
        "...qrrrrrrrqq...",
        "...GttttttttT...",
        "...GttttttttT...",
        "...GtYtttttTT...",
        "...GttttttttT...",
        "...GtptptptpT...",
        "...GptptptptT...",
        "...HHHHHHHHhm...",
        "...WWWkkkWWws...",
        "...wwwxmxGGGs...",
        "...wwwwwwGtTs...",
        "...wwwrwwGtTs...",
        "...sssssspptD...",
        "....~~~~~~~~~~..",
    ], ink, (g, x, y, tick, act) => {
        if (act !== "working") return;
        g.fillStyle = "#e0b183";
        g.fillRect(x + 7, y + 12, 1, 2);
        // pearls tumbling in the tank
        g.fillStyle = "#3f2a35";
        for (let i = 0; i < 3; i++) g.fillRect(x + 5 + i * 2, y + 4 + ((tick + i * 2) % 4), 1, 1);
    });
}

/** While somebody talks to it, toast pops up, and now and then it opens its eyes. */
function toaster(ink: KitchenInk): ItemSprite {
    return onCounter([
        "...WWWWWWWWWw...",
        "..WWxxxWxxxWws..",
        "..WWWWWWWWWWws..",
        "..HHHHHHHHHHhm..",
        "..WwwwwwwwwwsD..",
        "..WwwwwwwwwwsMm.",
        "..WwwwwwwwwwsDm.",
        "..wwwwwwwwawsD..",
        "..hhmmmmmmmmmM..",
        "..kk........kk..",
        "...~~~~~~~~~~~~.",
    ], ink, (g, x, y, tick, act) => {
        if (act !== "working") return;
        const beat = tick % 48;
        if (beat >= 36) {
            // pop!
            const up = Math.min(5, (beat - 35) * 2);
            g.fillStyle = "#c47f3f";
            g.fillRect(x + 4, y + 2 - up, 3, up);
            g.fillRect(x + 8, y + 2 - up, 3, up);
            g.fillStyle = "#ffd995";
            for (const dx of [5, 9]) g.fillRect(x + dx, y + 3 - up, 1, up - 1);
        } else if (beat >= 20 && beat < 30) {
            g.fillStyle = ink.char;
            g.fillRect(x + 5, y + 5, 1, 2);
            g.fillRect(x + 9, y + 5, 1, 2);
        }
    });
}

function microwave(ink: KitchenInk): ItemSprite {
    return onCounter([
        ".HHHHHHHHHHHHHh.",
        ".Hhhhhhhhhhhhhm.",
        ".hxxxxxxxxHkkkM.",
        ".hxKkkkkkxHcccM.",
        ".hxkKkkkkxHkkkM.",
        ".hxkkkkkKxHmkmM.",
        ".hxkkkkkkxHkkkM.",
        ".hxxxxxxxxHmkmM.",
        ".mmmmmmmmmmmmmM.",
        "..kk........kk..",
        "..~~~~~~~~~~~~~~",
    ], ink, (g, x, y, tick, act) => {
        // the clock stays lit after dark; heating lights the plate going round
        g.fillStyle = ink.cyan;
        g.fillRect(x + 11, y + 3, 3, 1);
        if (act !== "working") return;
        g.fillStyle = "#ffd873";
        g.fillRect(x + 3, y + 3, 6, 4);
        g.fillStyle = ink.red;
        g.fillRect(x + 4 + [0, 1, 2, 1][tick % 4]!, y + 4, 2, 2);
        g.fillStyle = ink.white;
        g.fillRect(x + 4, y + 6, 4, 1);
        steam(g, x + 7, y - 1, tick);
    }, true);
}

const mugs = (ink: KitchenInk): ItemSprite =>
    onCounter([
        "...........lL...",
        ".........lLlLl..",
        "..WWWWs.RRRRq...",
        "..WBBbwWRBBbqR..",
        "..WWwwsWrrrrqR..",
        "..WwwsD.rrrqq...",
        ".oOOOOOOOOOOOOu.",
        "..~~~~~~~~~~~~~.",
    ], ink);

const pastries = (ink: KitchenInk): ItemSprite =>
    onCounter([
        ".......Hm.......",
        ".....GGggGg.....",
        "...GGggggggGg...",
        "..GggggggrRggg..",
        "..GgYyYygrrqgg..",
        "..GyeYyeyYyegg..",
        "..GeegggeyeeGg..",
        "..WWWWWWWWWWWs..",
        "....wsssssD.....",
        "...wwwwwwwsD....",
        "...~~~~~~~~~~~..",
    ], ink);

/** The two-tile cafe counter: slate cabinets around an oak niche, laid with a croissant plate and a mug. */
function cafeCounter(ink: KitchenInk, e: CounterEdges): ItemSprite {
    const up = 5;
    const p = new Painter(32, up + COUNTER_H + SPILL);
    const f = ink.fronts.slate;
    counterTop(p, up, 32, ink, e);
    p.rect(0, up + 8, 32, 1, ink.oakShade).rect(0, up + 7, 32, 1, ink.oak);
    front(p, 0, up + 9, 32, f);
    // the open niche: bowls and a stack of plates on oak
    p.rect(11, up + 9, 10, 7, ink.oak).rect(12, up + 9, 8, 6, ink.oakShade).rect(12, up + 9, 8, 1, ink.charDark);
    p.rect(13, up + 12, 3, 1, ink.white).rect(13, up + 13, 3, 1, ink.whiteShade).rect(13, up + 14, 3, 1, ink.whiteMid);
    p.rect(17, up + 13, 2, 1, ink.cyan).rect(17, up + 14, 2, 1, ink.steelMid);
    for (const x of [3, 24]) p.rect(x, up + 10, 5, 1, ink.steelHi).rect(x, up + 11, 5, 1, f.shade);
    p.rect(0, up + 16, 32, 2, ink.kick);
    if (e.right) p.rect(31, up + 9, 1, 7, f.seam);
    else p.rect(30, up + 9, 2, 7, f.side).g.clearRect(31, up + 16, 1, 2);
    if (!e.left) p.rect(0, up + 9, 1, 7, f.hi).g.clearRect(0, up + 16, 1, 2);
    p.rect(e.left ? 0 : 1, up + 18, e.right ? 32 : 31, 1, ink.shadow).rect(e.left ? 0 : 2, up + 19, e.right ? 32 : 29, 1, ink.shadow);
    p.map(2, 0, [
        "...YyYy.......",
        ".yYeYyeYy.rR..",
        ".ye....ey.rrq.",
        "Wye.WW.eyWYyeW",
        "WWWWWWWWWWeeWs",
        ".wWWWWWWWWWWs.",
        "..~ssssssss~~.",
    ], letters(ink));
    p.map(20, 2, [
        "WWWWWs..",
        "WBBBbwW.",
        "WWWwws.W",
        "RrrrrqqW",
        "wwwwss..",
        ".~~~~~~.",
    ], letters(ink));
    return { ...p.done(), dy: SPILL };
}

/** Rows of a tall machine: 34 of body with its toe kick, then the floor shadow. */
const TALL = 34;

function tall(ink: KitchenInk): Painter {
    const p = new Painter(16, TALL + SPILL);
    p.rect(1, TALL - 2, 14, 2, ink.kick);
    return p.rect(1, TALL, 15, 1, ink.shadow).rect(2, TALL + 1, 13, 1, ink.shadow);
}

function fridge(ink: KitchenInk): ItemSprite {
    const p = tall(ink);
    // the top seen from above, then two doors over a freezer drawer
    p.rect(1, 0, 14, 1, ink.quartzHi).rect(0, 1, 16, 2, ink.quartzHi).rect(1, 2, 14, 1, ink.whiteMid);
    p.rect(0, 3, 16, 29, ink.whiteMid).rect(0, 3, 1, 29, ink.white).rect(14, 3, 2, 29, ink.whiteShade).rect(15, 3, 1, 29, ink.whiteDeep);
    p.rect(1, 3, 13, 1, ink.white).rect(7, 3, 1, 20, ink.whiteDeep).rect(8, 4, 1, 19, ink.white);
    p.rect(0, 23, 15, 1, ink.whiteDeep).rect(1, 24, 13, 1, ink.white).rect(1, 31, 14, 1, ink.whiteShade);
    // slim steel handles, each with a lit edge and its own shadow
    for (const x of [5, 9]) p.rect(x, 9, 1, 11, ink.steelMid).rect(x, 9, 1, 3, ink.steelHi).px(x, 19, ink.steelDark);
    p.rect(10, 10, 1, 10, ink.whiteShade);
    p.rect(4, 26, 7, 1, ink.steelMid).rect(4, 26, 2, 1, ink.steelHi).rect(4, 27, 7, 1, ink.whiteShade);
    // water and ice
    p.rect(1, 9, 3, 8, ink.charDark).rect(1, 9, 3, 1, ink.cyan).rect(1, 10, 3, 1, ink.char).px(2, 12, ink.steelHi).px(2, 13, ink.cyan).rect(1, 16, 3, 1, ink.steelMid);
    // magnets and a note
    p.rect(11, 7, 2, 2, ink.red).px(11, 7, ink.redHi).rect(12, 11, 2, 2, ink.amber);
    p.rect(11, 15, 3, 4, "#fff3b8").px(12, 15, "#38b6a6").rect(11, 17, 2, 1, "#d9bd72");
    return {
        ...p.done(),
        overlay: (g, x, y, _tick, act) => {
            // the doors swung open: lit shelves with things on them
            if (act !== "working") return;
            const fill = (dx: number, dy: number, w: number, h: number, color: string) => {
                g.fillStyle = color;
                g.fillRect(x + dx, y + dy, w, h);
            };
            fill(1, 4, 13, 19, "#dff6ff");
            fill(1, 4, 13, 1, "#ffffff");
            for (const row of [10, 16, 22]) fill(1, row, 13, 1, ink.steelMid);
            for (const [dx, dy, w, h, color] of [
                [2, 6, 2, 4, ink.red], [5, 7, 3, 3, ink.amber], [9, 6, 2, 4, ink.cyan], [12, 7, 1, 3, "#6fbf7a"],
                [2, 13, 4, 3, "#6fbf7a"], [7, 12, 2, 4, ink.white], [10, 13, 3, 3, ink.red],
                [2, 19, 3, 3, ink.amber], [6, 18, 2, 4, "#9d84e8"], [9, 20, 4, 2, "#f0b765"],
            ] as const) {
                fill(dx, dy, w, h, color);
                fill(dx, dy, 1, 1, "#ffffff");
            }
            fill(0, 4, 1, 19, ink.white);
            fill(14, 4, 2, 19, ink.whiteDeep);
        },
    };
}

/** Drinks and snacks on the vending machine's four shelves: [body, cap or label]. */
const STOCK: readonly (readonly (readonly [string, string])[])[] = [
    [["#ff8a3d", "#ffe28a"], ["#ffd23f", "#fff6c4"], ["#7ddc5a", "#e2ffb8"]],
    [["#3fc1ff", "#d8f6ff"], ["#ff5d8f", "#ffd3e1"], ["#a77bff", "#e8dcff"]],
    [["#ffd23f", "#e8434f"], ["#35d6a8", "#d3fff0"], ["#ff7043", "#ffe0c2"]],
    [["#ff5d8f", "#ffffff"], ["#4d8dff", "#dbe8ff"], ["#7ddc5a", "#ffffff"]],
];

function vending(ink: KitchenInk): ItemSprite {
    const p = tall(ink);
    p.rect(1, 0, 14, 1, ink.redHi).rect(0, 1, 16, 2, ink.redHi);
    p.rect(0, 3, 16, 29, ink.red).rect(0, 3, 1, 29, ink.redHi).rect(14, 3, 1, 29, ink.redShade).rect(15, 3, 1, 29, ink.redDeep);
    p.rect(1, 31, 14, 1, ink.redShade);
    // the lit case
    p.rect(1, 4, 11, 21, ink.redDeep).rect(2, 5, 9, 19, "#17405e").rect(2, 5, 9, 1, "#ffffff").rect(2, 6, 9, 1, "#b5f3ff");
    STOCK.forEach((row, i) => {
        const y = 7 + i * 4;
        p.rect(2, y, 9, 3, i < 2 ? "#2b6c8f" : "#235a7a");
        row.forEach(([body, cap], j) => p.rect(2 + j * 3, y, 2, 3, body).rect(2 + j * 3, y, 2, 1, cap));
        p.rect(2, y + 3, 9, 1, "#a5e6f5");
    });
    p.rect(2, 23, 9, 1, "#17405e");
    // two slanted reflections across the glass
    for (let i = 0; i < 9; i++) p.rect(10 - i, 6 + i, 1, 2, "rgba(255, 255, 255, 0.34)");
    for (let i = 0; i < 7; i++) p.px(10 - i, 11 + i, "rgba(255, 255, 255, 0.26)");
    // screen, keypad, card reader
    p.rect(12, 6, 2, 3, ink.charDark).rect(12, 7, 2, 1, ink.cyan);
    for (const y of [11, 13, 15]) p.px(12, y, ink.white).px(13, y, ink.whiteShade);
    p.rect(12, 18, 2, 3, ink.charDark).px(12, 19, ink.amber).px(13, 19, ink.steelHi);
    // the tray
    p.rect(2, 26, 10, 4, ink.charDark).rect(2, 26, 10, 1, ink.redDeep).rect(3, 28, 8, 1, ink.char).rect(2, 30, 10, 1, ink.redHi);
    const lit = p.done();
    return {
        ...lit,
        dy: SPILL,
        live: true,
        overlay(g, x, y, tick, act) {
            // the case keeps its light when the room goes to moonlight, and spills some on the floor
            g.drawImage(lit.img, 2, 5, 9, 19, x + 2, y + 5, 9, 19);
            g.fillStyle = tick % 16 < 8 ? "rgba(150, 230, 255, 0.13)" : "rgba(150, 230, 255, 0.10)";
            g.fillRect(x + 1, y + TALL, 14, 5);
            g.fillRect(x + 3, y + TALL + 5, 10, 3);
            if (act !== "working") return;
            g.fillStyle = tick % 4 < 2 ? "#fffbb3" : ink.cyan;
            g.fillRect(x + 12, y + 7, 2, 1);
            g.fillStyle = "#ffd23f";
            g.fillRect(x + 6, y + 27, 3, 2);
        },
    };
}

export const kitchenArt = (ink: KitchenInk) => ({
    espresso: espresso(ink),
    coffee: coffee(ink),
    boba: boba(ink),
    toaster: toaster(ink),
    microwave: microwave(ink),
    mugs: mugs(ink),
    pastries: pastries(ink),
    snackTable: joining((e) => cafeCounter(ink, e)),
    fridge: { ...fridge(ink), dy: SPILL },
    vending: vending(ink),
});
