// Fun furniture both styles share, from a small ink set (the kitchen is in kitchen.ts): TV, ping pong table, treadmill, weight bench and arcade cabinet. `overlay` brings them alive while someone uses them
// (activity "working"). The agents' side of it is in activityModel.

import { sealPlush } from "./centerpiece";
import { Painter } from "./paint";
import type { ItemSprite } from "./styles/types";
import { drawShow } from "./tvShows";

export type LeisureInk = {
    line: string;
    body: string;
    bodyLit: string;
    bodyDark: string;
    accent: string;
    accent2: string;
    wood: string;
    woodDark: string;
    metal: string;
    metalDark: string;
    screen: string;
    glow: string;
    table: string;
    tea: string;
};

export const LEISURE_PIXEL: LeisureInk = { line: "#2a1c12", body: "#d7dbe6", bodyLit: "#f2f4f9", bodyDark: "#a7adc0", accent: "#c0504a", accent2: "#4a86c0", wood: "#a8714a", woodDark: "#734a2c", metal: "#9aa0b2", metalDark: "#565c70", screen: "#232a3d", glow: "#8fe3ff", table: "#2f6f4f", tea: "#c99a6b" };
export const LEISURE_PASTEL: LeisureInk = { line: "#9a6fa8", body: "#fff4fa", bodyLit: "#ffffff", bodyDark: "#f3d3ea", accent: "#ff9ec7", accent2: "#a9c8ff", wood: "#f3c9a0", woodDark: "#d9a577", metal: "#d9cff0", metalDark: "#a99ac8", screen: "#5b4a78", glow: "#d6efff", table: "#a8e0c0", tea: "#f0c4a0" };

const SHADOW = "rgba(20, 16, 30, 0.14)";
export type LeisureKind = "tv" | "pingpong" | "treadmill" | "weights" | "arcade" | "lamp" | "lavaLamp" | "centerpiece";

function grounded(w: number, h: number, inset = 2): Painter {
    const p = new Painter(w, h);
    return p.rect(inset, h - 3, w - inset * 2 + 1, 2, SHADOW)
        .rect(inset + 2, h - 1, w - inset * 2 - 2, 1, SHADOW)
        .rect(inset + 1, h - 2, w - inset * 2 - 1, 1, SHADOW);
}

/** A flat screen on a low media console: the console stands on the floor, the set stands on the console. */
function tv(ink: LeisureInk): ItemSprite {
    const p = grounded(32, 32, 0);
    // console: feet, a top seen from above, then its front with a drawer either side of an open shelf
    for (const x of [3, 26]) p.rect(x, 28, 3, 3, ink.line).rect(x + 1, 28, 1, 2, ink.woodDark);
    p.box(0, 19, 32, 10, ink.wood, ink.line).rect(1, 20, 30, 2, ink.tea).rect(1, 22, 30, 1, ink.woodDark)
        .rect(1, 27, 30, 1, ink.woodDark);
    p.rect(10, 23, 12, 5, ink.line).rect(11, 23, 10, 4, ink.screen)
        .rect(12, 25, 8, 2, ink.metal).rect(12, 25, 8, 1, ink.body).px(18, 26, ink.glow);
    for (const x of [4, 25]) p.rect(x, 24, 3, 1, ink.line);
    // the stand and the shade it throws on the console
    p.rect(8, 21, 17, 1, ink.woodDark).rect(9, 20, 14, 1, ink.line).rect(13, 18, 6, 2, ink.line).rect(14, 18, 4, 2, ink.metalDark);
    // the set: a thin bezel right around the 26x13 picture, with a sheen on the glass while it is off
    p.box(1, 1, 30, 17, ink.metalDark, ink.line).rect(2, 2, 28, 1, ink.metal).rect(3, 3, 26, 13, ink.screen);
    for (let i = 0; i < 6; i++) p.rect(11 - i, 4 + i, 3, 1, ink.metalDark).px(16 - i, 4 + i, ink.metalDark);
    p.px(27, 16, ink.accent);
    return {
        ...p.done(),
        overlay: (g, x, y, tick, act) => {
            if (act !== "working") return;
            drawShow(g, x + 3, y + 3, tick);
        },
    };
}

function pingpong(ink: LeisureInk): ItemSprite {
    const p = grounded(48, 28, 4);
    p.rect(6, 17, 3, 10, ink.metalDark).rect(39, 17, 3, 10, ink.metalDark);
    p.box(1, 7, 46, 12, ink.table, ink.line).rect(2, 8, 44, 1, ink.bodyLit).rect(2, 13, 44, 1, ink.bodyLit);
    p.rect(2, 16, 44, 1, ink.body).rect(2, 17, 44, 1, ink.metalDark)
        .rect(6, 19, 1, 7, ink.metal).rect(39, 19, 1, 7, ink.metal);
    p.rect(23, 3, 2, 12, ink.bodyDark).rect(23, 3, 2, 1, ink.line);
    return {
        ...p.done(),
        overlay: (g, x, y, tick, act) => {
            if (act !== "working") return;
            const t = (tick % 8) / 4;
            const u = t < 1 ? t : 2 - t;
            g.fillStyle = "#ffffff";
            g.fillRect(Math.round(x + 3 + u * 40), Math.round(y + 8 - Math.abs(Math.sin(u * Math.PI * 2)) * 7), 2, 2);
        },
    };
}

function treadmill(ink: LeisureInk): ItemSprite {
    const p = grounded(32, 28, 2);
    // a long dark belt, the front rail under it
    p.box(1, 17, 30, 9, ink.metal, ink.line).rect(2, 18, 28, 5, ink.screen).rect(3, 24, 26, 1, ink.bodyLit);
    p.rect(26, 4, 2, 15, ink.line).box(21, 2, 10, 6, ink.accent, ink.line).rect(23, 4, 6, 2, ink.glow);
    p.rect(18, 10, 9, 2, ink.line).rect(18, 10, 8, 1, ink.metal)
        .rect(22, 3, 8, 1, ink.bodyLit).rect(22, 6, 8, 1, ink.metalDark)
        .rect(2, 24, 28, 1, ink.metalDark).rect(3, 23, 24, 1, ink.bodyLit);
    return {
        ...p.done(),
        overlay: (g, x, y, tick, act) => {
            if (act !== "working") return;
            // slanted stripes racing backwards, and the console counting
            g.fillStyle = ink.bodyDark;
            for (let i = 0; i < 4; i++) {
                const at = 3 + ((((i * 7 - tick * 3) % 28) + 28) % 28);
                for (let d = 0; d < 5; d++) g.fillRect(x + Math.min(28, at + 1 - Math.floor(d / 2)), y + 18 + d, 2, 1);
            }
            g.fillStyle = ink.accent2;
            g.fillRect(x + 23, y + 4, 2 + (tick % 5), 2);
        },
    };
}

function weights(ink: LeisureInk): ItemSprite {
    const p = grounded(32, 20, 2);
    p.box(6, 10, 20, 5, ink.accent, ink.line).rect(8, 14, 2, 5, ink.metalDark).rect(22, 14, 2, 5, ink.metalDark);
    p.rect(3, 3, 2, 16, ink.line).rect(27, 3, 2, 16, ink.line).rect(2, 4, 28, 1, ink.metal);
    p.rect(7, 11, 17, 1, ink.tea).rect(7, 13, 18, 1, ink.woodDark)
        .rect(4, 5, 24, 1, ink.metalDark).rect(4, 4, 21, 1, ink.body);
    for (const x of [0, 29]) p.box(x, 1, 3, 8, ink.metalDark, ink.line).rect(x + 1, 2, 1, 3, ink.metal);
    return p.done();
}

function arcade(ink: LeisureInk): ItemSprite {
    const p = grounded(16, 30, 1);
    p.box(1, 1, 14, 28, ink.accent2, ink.line).rect(3, 3, 10, 3, ink.accent);
    p.box(2, 7, 12, 10, ink.screen, ink.line);
    p.box(1, 17, 14, 4, ink.bodyDark, ink.line).rect(4, 18, 1, 2, ink.line).px(9, 19, ink.accent).px(11, 19, ink.table);
    p.rect(2, 2, 12, 1, ink.bodyLit).rect(2, 6, 12, 1, ink.metalDark)
        .rect(13, 7, 1, 10, ink.metalDark).rect(3, 18, 10, 1, ink.bodyLit).px(4, 18, ink.accent)
        .rect(2, 21, 12, 1, ink.metalDark).rect(3, 27, 10, 1, ink.screen);
    for (let x = 4; x < 12; x += 2) p.rect(x, 24, 1, 2, ink.metalDark);
    return {
        ...p.done(),
        live: true,
        overlay: (g, x, y, tick, act) => {
            const playing = act === "working";
            g.fillStyle = playing ? ink.glow : ink.metalDark;
            g.fillRect(x + 4 + (playing ? (tick * 2) % 8 : 3), y + 9 + (playing ? tick % 4 : 1), 2, 2);
            if (!playing) return;
            g.fillStyle = ink.accent;
            g.fillRect(x + 4, y + 14, 8, 1);
        },
    };
}

/** A floor lamp; its light after dark is painted by lightsModel. */
function lamp(ink: LeisureInk): ItemSprite {
    const p = grounded(16, 30, 3);
    p.box(4, 25, 8, 4, ink.metalDark, ink.line).rect(5, 26, 5, 1, ink.body)
        .box(6, 10, 4, 17, ink.metalDark, ink.line).rect(7, 11, 1, 15, ink.tea)
        .rect(11, 11, 1, 4, ink.woodDark).rect(11, 15, 2, 2, ink.tea);
    p.map(2, 2, [
        "...######...", "..#wwwwtd#..", "..#hhhhyt#..", "..#hwwyyt#..",
        ".#yhwwyytd#.", ".#yhwwyytd#.", ".#yhwwyytd#.", "#yyhwwyyttd#",
        "#hhhhyyyytd#", ".#tthhhhtt#.", "..########..",
    ], { "#": ink.line, h: "#fff5c3", w: "#fffef3", y: "#ffdf94", t: "#eda755", d: "#bf7150" });
    return p.done();
}

/** A lava lamp on a stool: its blobs never stop rising and sinking. */
function lavaLamp(ink: LeisureInk): ItemSprite {
    const p = grounded(16, 28, 2);
    p.box(3, 20, 10, 3, ink.wood, ink.line).rect(4, 23, 1, 4, ink.line).rect(11, 23, 1, 4, ink.line);
    p.box(5, 16, 6, 5, ink.metal, ink.line);
    p.box(5, 4, 6, 13, "#7b4fb8", ink.line).rect(6, 5, 1, 11, "#a77fe0");
    p.box(6, 1, 4, 4, ink.metal, ink.line);
    return {
        ...p.done(),
        live: true,
        overlay: (g, x, y, tick) => {
            g.fillStyle = "#ff7fb0";
            g.fillRect(x + 6, y + 14, 4, 2);
            // two blobs, up and down at their own pace
            for (const [phase, pace, dx, size] of [[0, 3, 6, 3], [17, 4, 7, 2]] as const) {
                const at = Math.floor((tick + phase) / pace) % 16;
                const top = y + 13 - (at < 8 ? at : 16 - at);
                g.fillStyle = "#ff7fb0";
                g.fillRect(x + dx, top, size, size);
                g.fillStyle = "#ffdeaa";
                g.fillRect(x + dx, top, 1, 1);
            }
        },
    };
}

export const leisureArt = (ink: LeisureInk): Record<LeisureKind, ItemSprite> => ({
    tv: tv(ink),
    pingpong: pingpong(ink),
    treadmill: treadmill(ink),
    weights: weights(ink),
    arcade: arcade(ink),
    lamp: lamp(ink),
    lavaLamp: lavaLamp(ink),
    centerpiece: sealPlush(),
});
