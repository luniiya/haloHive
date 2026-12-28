// "Pastel": the office. Candy pink, lavender and sky, soft plum outlines,
// gingham floors, pixel-rounded corners. Every color below is a token; the art only uses these names.

import { PIXEL_FONT } from "../bubbleFontModel";
import type { PixelMap } from "../chibis";
import { chairOf, DESK_SEAT, finishOf, FLOOR_KITCHEN, FLOOR_REST, isDeskKind, rotOf, type ChairKind } from "../officeModel";
import { glassTop, glassWall, glaze, PASTEL_GLASS } from "../glass";
import { couchArt, type CouchInk } from "../couch";
import { aquariumArt, cushionArt, GEAR_PASTEL, printerArt, rackArt } from "../gear";
import { CEO_PASTEL, ceoDeskArt } from "../ceoDesk";
import { counterArt, KITCHEN_PASTEL, kitchenArt, kitchenTile, PASTEL_TILES } from "../kitchen";
import { LEISURE_PASTEL, leisureArt } from "../leisure";
import { lampArt } from "../lamps";
import { partitionArt } from "../partition";
import { Painter, type Sprite } from "../paint";
import { bevel, contact, desktop, lightChair, lightDesk, lightLift, monitor, nightKit } from "./night";
import type { ItemSprite, Scheme, StyleKit, StyleTokens } from "./types";

const LIGHT = {
    line: "#b98ac4",
    wood: "#fffafd",
    woodShade: "#fde8f3",
    woodDark: "#f2c4dc",
    fabric: "#ff9ec7",
    fabricLight: "#ffc4df",
    fabricDark: "#e57fae",
    accent: "#c9b6ff",
    accentLight: "#e6dcff",
    accentDark: "#9d84e8",
    sky: "#a8dcff",
    skyLight: "#d6efff",
    cloud: "#ffffff",
    leaf: "#8fd6a0",
    leafDark: "#5fb57a",
    heart: "#ff7f9e",
    yellow: "#ffe08a",
    ink: "#5b4568",
    wall: "#f6eeff",
    wallStripe: "#eee3ff",
    wallCap: "#d9c9ff",
    wallCapLine: "#a98ae6",
    wainscot: "#fff4fa",
    trim: "#ffb3d6",
    trimDark: "#e98bb8",
    floorA: "#fff4f9",
    floorB: "#ffe7f2",
    floorC: "#ffd9eb",
    restA: "#f4f0ff",
    restB: "#ebe3ff",
    restHeart: "#ddd0ff",
    dot: "#ffffff",
};

// Night uses these same textures, dimmed as a whole (night.ts): there is no separate dark art.
const C = LIGHT;

const HEART: PixelMap = [".h.h.", "hhhhh", ".hhh.", "..h.."];
const HEART_BIG: PixelMap = [".hh.hh.", "hhhhhhh", "hhhhhhh", ".hhhhh.", "..hhh..", "...h..."];
const LEAVES: PixelMap = [
    "......gg........",
    ".....gGg..gg....",
    "..gg..gG.gGg....",
    ".gGgg.GgGg...gg.",
    "..ggGgGGg...gGg.",
    "....gGGGgggGgg..",
    "..gggGGGGGgg....",
    ".gGg..gGGg..gg..",
    "..gg..gGGgggGg..",
    "......gGG.......",
];
const leafInk = { g: C.leaf, G: C.leafDark };

function floor(kind: number, col: number, row: number): Sprite {
    const p = new Painter(16, 16);
    if (kind === FLOOR_KITCHEN) {
        return kitchenTile(PASTEL_TILES, (col + row) % 2 === 0);
    } else if (kind === FLOOR_REST) {
        const alt = (col + row) % 2 === 0;
        p.rect(0, 0, 16, 16, alt ? C.restA : C.restB);
        if (!alt) p.map(5, 6, HEART, { h: C.restHeart });
    } else {
        // gingham, like the site background: two crossing bands, a white dot where neither runs
        p.rect(0, 0, 16, 16, C.floorA).rect(0, 0, 8, 16, C.floorB).rect(0, 0, 16, 8, C.floorB).rect(0, 0, 8, 8, C.floorC);
        p.rect(11, 11, 2, 2, C.dot);
    }
    return p.done();
}

function wall(mask: number, face: boolean): Sprite {
    const n = mask & 1;
    const e = mask & 2;
    const w = mask & 8;
    if (!face) {
        // seen from above: the wall's top
        const p = new Painter(16, 16).rect(0, 0, 16, 16, C.wallCap);
        if (!n) p.rect(0, 0, 16, 1, C.wallCapLine);
        if (!w) p.rect(0, 0, 1, 16, C.wallCapLine);
        if (!e) p.rect(15, 0, 1, 16, C.wallCapLine);
        if (!(mask & 4)) p.rect(0, 15, 16, 1, C.wallCapLine);
        return p.done();
    }
    // the face we look at: a lilac cap, striped wallpaper, a white wainscot and a pink baseboard
    const p = new Painter(16, 32);
    p.rect(0, 0, 16, 5, C.wallCap).rect(0, 4, 16, 1, C.wallCapLine);
    if (!n) p.rect(0, 0, 16, 1, C.wallCapLine);
    p.rect(0, 5, 16, 17, C.wall);
    for (let x = 1; x < 16; x += 4) p.rect(x, 5, 2, 17, C.wallStripe);
    p.rect(0, 22, 16, 6, C.wainscot).rect(0, 22, 16, 1, C.trim);
    p.rect(0, 28, 16, 3, C.trim).rect(0, 31, 16, 1, C.trimDark);
    if (!w) p.rect(0, 0, 1, 32, C.wallCapLine);
    if (!e) p.rect(15, 0, 1, 32, C.wallCapLine);
    return p.done();
}

/** Draws any interchangeable chair style centered at `cx` on a `w x h` back-layer canvas (bottom-aligned to the 32px desk). */
function chairSprite(kind: ChairKind, cx: number, w: number, h: number, dark: boolean): Sprite {
    const pal = C;
    const p = new Painter(w, h);
    const dy = h - 32; // bottom-align to standard 32px desk coordinates
    const x0 = Math.round(cx);
    const consoleBody = "#6c5985";
    const consoleTop = "#8670a3";
    const consoleDark = "#4b3b61";
    const gold = "#f6c958";
    const goldDark = "#b88424";

    if (kind === "wooden") {
        // cozy slatted wooden study chair
        p.box(x0 - 6, dy + 4, 12, 10, pal.woodShade, pal.line).rect(x0 - 4, dy + 6, 8, 6, pal.wood);
        p.rect(x0 - 2, dy + 6, 1, 6, pal.line).rect(x0 + 1, dy + 6, 1, 6, pal.line);
        p.box(x0 - 6, dy + 13, 12, 5, pal.fabricLight, pal.fabricDark);
        p.rect(x0 - 5, dy + 18, 2, 3, pal.line).rect(x0 + 3, dy + 18, 2, 3, pal.line);
    } else if (kind === "library") {
        // plush cushioned library chair with wooden arms
        p.box(x0 - 7, dy + 3, 14, 11, pal.accent, pal.accentDark).rect(x0 - 5, dy + 5, 10, 7, pal.accentLight);
        p.box(x0 - 8, dy + 11, 3, 5, pal.woodShade, pal.line).box(x0 + 5, dy + 11, 3, 5, pal.woodShade, pal.line);
        p.box(x0 - 7, dy + 13, 14, 5, pal.accentLight, pal.accentDark);
        p.rect(x0 - 1, dy + 18, 2, 3, pal.line).rect(x0 - 4, dy + 20, 8, 1, pal.line);
    } else if (kind === "task") {
        // compact rounded sky task chair
        p.box(x0 - 5, dy + 5, 10, 9, pal.sky, pal.accentDark).rect(x0 - 3, dy + 7, 6, 5, pal.skyLight);
        p.box(x0 - 5, dy + 13, 10, 5, pal.skyLight, pal.accentDark);
        p.rect(x0 - 1, dy + 18, 2, 3, pal.line).rect(x0 - 4, dy + 20, 8, 1, pal.line);
    } else if (kind === "mesh") {
        // ribbed ergonomic mesh office chair
        p.box(x0 - 6, dy + 2, 12, 12, pal.accentDark, pal.line).rect(x0 - 4, dy + 4, 8, 8, pal.accent);
        for (let y = dy + 5; y <= dy + 11; y += 2) p.rect(x0 - 4, y, 8, 1, pal.accentLight);
        p.rect(x0 - 7, dy + 11, 2, 5, pal.line).rect(x0 + 5, dy + 11, 2, 5, pal.line);
        p.box(x0 - 6, dy + 13, 12, 5, pal.accent, pal.line);
        p.rect(x0 - 1, dy + 18, 2, 3, pal.line).rect(x0 - 4, dy + 20, 8, 1, pal.line);
    } else if (kind === "command") {
        // angular high-back dark security command chair
        p.box(x0 - 6, dy + 1, 12, 13, consoleBody, consoleDark).rect(x0 - 4, dy + 3, 8, 9, consoleTop).rect(x0 - 3, dy + 2, 6, 2, pal.accent);
        p.rect(x0 - 7, dy + 11, 2, 5, consoleDark).rect(x0 + 5, dy + 11, 2, 5, consoleDark);
        p.box(x0 - 6, dy + 13, 12, 5, consoleBody, consoleDark);
        p.rect(x0 - 1, dy + 18, 2, 3, consoleDark);
    } else if (kind === "racing") {
        // winged racing chair with center stripe
        p.box(x0 - 7, dy + 0, 14, 14, consoleBody, consoleDark).rect(x0 - 5, dy + 2, 10, 10, consoleTop);
        p.rect(x0 - 1, dy + 2, 2, 10, pal.fabric).rect(x0 - 7, dy + 4, 2, 8, pal.fabricDark).rect(x0 + 5, dy + 4, 2, 8, pal.fabricDark);
        p.box(x0 - 7, dy + 13, 14, 5, consoleBody, consoleDark);
        p.rect(x0 - 1, dy + 18, 2, 3, consoleDark);
    } else if (kind === "throne") {
        // grand tall tufted executive throne chair
        const top = Math.max(0, dy - 2);
        p.box(x0 - 9, top, 18, dy + 14 - top, pal.fabricDark, pal.line).rect(x0 - 7, top + 2, 14, dy + 10 - top, pal.fabric);
        p.rect(x0 - 6, top + 3, 12, dy + 8 - top, pal.fabricLight);
        p.px(x0 - 3, top + 5, pal.fabricDark).px(x0 + 2, top + 5, pal.fabricDark).px(x0 - 1, top + 8, pal.fabricDark);
        p.rect(x0 - 4, top + 1, 8, 1, gold);
        p.box(x0 - 11, dy + 9, 4, 7, pal.woodShade, pal.line).box(x0 + 7, dy + 9, 4, 7, pal.woodShade, pal.line);
        p.box(x0 - 9, dy + 13, 18, 5, pal.fabric, pal.fabricDark);
        p.rect(x0 - 1, dy + 18, 2, 3, goldDark);
    } else {
        // classic swivel chair
        p.box(x0 - 6, dy + 3, 12, 11, pal.fabric, pal.fabricDark).rect(x0 - 4, dy + 5, 8, 7, pal.fabricLight).map(x0 - 2, dy + 6, HEART, { h: pal.fabric });
        p.box(x0 - 7, dy + 11, 3, 5, pal.accent, pal.accentDark).box(x0 + 4, dy + 11, 3, 5, pal.accent, pal.accentDark);
        p.box(x0 - 6, dy + 13, 12, 5, pal.fabricLight, pal.fabricDark);
        p.rect(x0 - 1, dy + 18, 2, 3, pal.line).rect(x0 - 4, dy + 20, 8, 1, pal.line);
    }
    lightChair(p, kind, x0, pal.line, pal.accent, 6);
    return p.done();
}

function desk(): ItemSprite {
    const p = new Painter(32, 32);
    // 2-wide tabletop and front apron; the agent sits behind on the left, monitor sits on the right
    p.box(0, 15, 32, 9, C.wood, C.line).rect(1, 17, 30, 1, C.cloud);
    desktop(p);
    p.box(1, 22, 30, 6, C.woodShade, C.line).map(14, 23, HEART, { h: C.fabric });
    p.box(2, 27, 4, 5, C.woodDark, C.line).box(26, 27, 4, 5, C.woodDark, C.line);
    // keyboard in front of the seated agent (left side)
    p.box(4, 18, 11, 3, C.accentLight, C.accentDark);
    // monitor on the right half (back to us) so it never hides the agent's face
    p.box(17, 8, 13, 10, C.accent, C.accentDark).map(21, 11, HEART, { h: C.cloud });
    p.rect(22, 18, 3, 2, C.accentDark).rect(20, 20, 7, 1, C.accentDark);
    lightDesk(p);
    monitor(p, 17, 8, 13, 10);
    return p.done();
}

/** IT desk (2x2): modern sibling to Retro desk — slim metal-leg desk, flat keyboard, sleek flatscreen monitor BACK + compact PC tower. */
function itDesk(dark: boolean): ItemSprite {
    const pal = C;
    const metal = "#9c87bd";
    const metalDark = "#6c588c";
    const tower = "#5e4b7a";
    const p = new Painter(32, 32);
    // sleek minimalist modern tabletop + thin front lip + slim metal legs
    p.box(0, 15, 32, 8, "#d9a674", "#8a5a3c").rect(1, 16, 30, 1, "#edc596").rect(4, 21, 9, 1, "#c48f60").rect(17, 22, 8, 1, "#c48f60");
    desktop(p);
    p.rect(1, 22, 30, 2, "#b47f54").rect(1, 23, 30, 1, "#8a5a3c");
    p.rect(2, 24, 3, 8, metal).rect(2, 24, 1, 8, metalDark).rect(27, 24, 3, 8, metal).rect(29, 24, 1, 8, metalDark);
    p.rect(5, 29, 22, 1, metalDark); // sleek crossbar
    // flat slim mechanical keyboard + mousepad in front of seat (x=3..15)
    p.box(3, 18, 10, 3, metalDark, metalDark).rect(4, 19, 8, 1, pal.cloud);
    p.rect(13, 19, 2, 2, pal.fabric);
    // ultra-thin modern flatscreen monitor BACK on slim silver stand (facing the agent!)
    p.box(15, 9, 11, 8, pal.cloud, metalDark).rect(16, 10, 9, 1, pal.skyLight).rect(19, 12, 3, 2, pal.accent);
    p.rect(20, 17, 2, 3, metal).rect(18, 20, 6, 1, metalDark);
    // compact modern desktop PC tower on far right edge with glowing accent strip
    p.box(26, 10, 6, 11, tower, metalDark).rect(27, 11, 1, 9, pal.sky).px(29, 12, pal.leaf).rect(28, 15, 3, 4, metalDark);

    const glow = "rgba(168, 220, 255, 0.34)";
    lightDesk(p);
    monitor(p, 15, 9, 11, 8);
    return {
        ...p.done(),
        overlay: (g, x, y, tick, act) => {
            if (act === "empty") return;
            g.fillStyle = glow;
            g.fillRect(x + 16, y + 8, 9, 1);
            // pulsing RGB/status strip + blinking HDD LED on the PC tower
            const stripColors = [pal.sky, pal.fabric, pal.accentLight, pal.leaf];
            g.fillStyle = act === "working" ? stripColors[tick % stripColors.length]! : pal.sky;
            g.fillRect(x + 27, y + 11, 1, 9);
            g.fillStyle = act === "working" && tick % 2 === 0 ? pal.yellow : pal.leaf;
            g.fillRect(x + 29, y + 12, 1, 1);
        },
    };
}

/** Study desk (2x2): cozy wooden study desk; flat notebook in front of seat (x=9), laptop back + glowing lamp on the right. */
function studyDesk(dark: boolean): ItemSprite {
    const pal = C;
    const p = new Painter(32, 32);
    p.box(0, 15, 32, 9, pal.wood, pal.line).rect(1, 17, 30, 1, pal.cloud);
    desktop(p);
    p.box(1, 22, 30, 5, pal.woodShade, pal.line);
    p.box(2, 26, 4, 6, pal.woodDark, pal.line);
    // compact side drawer cabinet on the right
    p.box(20, 22, 10, 10, pal.woodShade, pal.line).rect(21, 26, 8, 1, pal.line).rect(24, 24, 2, 1, pal.fabric).rect(24, 28, 2, 1, pal.fabric);
    // flat open notebook + pencil in front of the seated agent (x=4..14, y=18..21 — never hides the chibi!)
    p.box(4, 17, 10, 5, pal.cloud, pal.line).rect(9, 18, 1, 3, pal.line).rect(5, 19, 3, 1, pal.accent).rect(11, 19, 2, 1, pal.accent);
    // neat little book stack on the far-left front corner
    p.rect(1, 19, 3, 2, pal.fabric).rect(1, 17, 3, 2, pal.sky);
    // sleek laptop BACK offset to the right (facing the agent, not hiding their face)
    p.box(16, 12, 9, 7, pal.accentLight, pal.accentDark).rect(17, 18, 7, 2, pal.cloud).px(20, 15, pal.cloud);
    // arched gooseneck desk lamp on the far right
    p.rect(26, 19, 4, 2, pal.accentDark).rect(28, 8, 2, 11, pal.line).rect(25, 6, 4, 2, pal.line);
    p.box(23, 7, 6, 4, pal.yellow, pal.trimDark).rect(24, 10, 4, 1, pal.cloud);

    const glow = "rgba(255, 224, 138, 0.34)";
    lightDesk(p);
    monitor(p, 16, 12, 9, 7);
    return {
        ...p.done(),
        overlay: (g, x, y, tick, act) => {
            if (act === "empty") return;
            const pulse = act === "working" && tick % 4 === 0 ? 1 : 0;
            g.fillStyle = pal.cloud;
            g.fillRect(x + 24, y + 10, 4, 1);
            g.fillStyle = glow;
            g.fillRect(x + 22 - pulse, y + 11, 8 + pulse * 2, 3);
            g.fillRect(x + 20, y + 14, 10, 5);
        },
    };
}

/** Research desk (3x2): wide scholar desk; flat open book in front of seat (x=24), books + laptop back left, globe + lamp right. */
function researchDesk(dark: boolean): ItemSprite {
    const pal = C;
    const p = new Painter(48, 32);
    p.box(0, 15, 48, 9, pal.wood, pal.line).rect(1, 17, 46, 1, pal.cloud);
    desktop(p);
    p.box(1, 22, 46, 5, pal.woodShade, pal.line);
    p.box(2, 23, 11, 9, pal.woodShade, pal.line).rect(3, 27, 9, 1, pal.line).rect(6, 25, 3, 1, pal.accentDark).rect(6, 29, 3, 1, pal.accentDark);
    p.box(35, 23, 11, 9, pal.woodShade, pal.line).rect(36, 27, 9, 1, pal.line).rect(39, 25, 3, 1, pal.accentDark).rect(39, 29, 3, 1, pal.accentDark);
    // left wing: thick reference book stack + slim laptop BACK angled on the left wing
    p.rect(2, 16, 6, 3, pal.fabric).rect(2, 13, 5, 3, pal.accent).rect(3, 10, 4, 3, pal.leaf).rect(2, 19, 6, 1, pal.line);
    p.box(8, 12, 9, 7, pal.accentLight, pal.accentDark).rect(9, 18, 7, 2, pal.cloud).px(12, 15, pal.cloud);
    // center (x=19..29): flat open book + scattered sticky notes (chibi 100% unobstructed!)
    p.box(19, 17, 10, 5, pal.cloud, pal.line).rect(24, 18, 1, 3, pal.line).rect(20, 19, 3, 1, pal.accent).rect(26, 19, 2, 1, pal.accent);
    p.rect(30, 19, 3, 2, pal.yellow).rect(16, 20, 2, 2, pal.fabricLight);
    // right wing: mini blue/green desk globe + arched reading lamp
    p.rect(35, 19, 6, 2, pal.trimDark).rect(37, 17, 2, 2, pal.trimDark);
    p.box(34, 9, 8, 8, pal.sky, pal.line).rect(35, 10, 3, 2, pal.leaf).rect(38, 12, 3, 3, pal.leaf).rect(35, 14, 2, 2, pal.leafDark).px(36, 10, pal.cloud);
    p.rect(33, 10, 1, 6, pal.yellow).rect(34, 16, 4, 1, pal.yellow);
    p.rect(42, 19, 4, 2, pal.accentDark).rect(44, 8, 2, 11, pal.line).rect(41, 6, 4, 2, pal.line);
    p.box(39, 7, 6, 4, pal.yellow, pal.trimDark);

    const glow = "rgba(255, 224, 138, 0.3)";
    lightDesk(p);
    monitor(p, 8, 12, 9, 7);
    return {
        ...p.done(),
        overlay: (g, x, y, tick, act) => {
            if (act === "empty") return;
            g.fillStyle = glow;
            g.fillRect(x + 38, y + 11, 8, 5);
            if (act === "working") {
                g.fillStyle = pal.cloud;
                g.fillRect(x + 35 + (tick % 3), y + 11, 1, 1);
                g.fillStyle = tick % 2 === 0 ? pal.skyLight : pal.accentLight;
                g.fillRect(x + 11, y + 14, 3, 1);
            }
        },
    };
}

/** Comms desk (2x2): curved reception front with chat badge, bell/phone left, monitor BACK w/ ON-AIR light + headset stand right. */
function commsDesk(): ItemSprite {
    const pal = C;
    const p = new Painter(32, 32);
    // curved reception front facing visitors with chat-bubble emblem
    p.box(0, 15, 32, 9, pal.wood, pal.line).rect(1, 16, 30, 2, pal.fabricLight);
    desktop(p, true);
    p.box(1, 22, 30, 8, pal.woodShade, pal.line).rect(2, 23, 28, 1, pal.trim);
    p.box(12, 24, 8, 5, pal.cloud, pal.line).rect(14, 26, 4, 1, pal.fabric).px(15, 29, pal.line);
    p.rect(2, 30, 4, 2, pal.woodDark).rect(26, 30, 4, 2, pal.woodDark);
    // desk bell / mini phone on far left
    p.box(1, 17, 4, 4, pal.fabric, pal.fabricDark).rect(2, 16, 2, 1, pal.yellow);
    // flat compact keyboard in front of seat (x=6..15)
    p.box(6, 18, 9, 3, pal.accentLight, pal.accentDark);
    // slim monitor BACK facing the agent, with top tally/ON-AIR bar facing outward toward the room
    p.box(17, 9, 9, 9, pal.accent, pal.accentDark).rect(19, 12, 5, 3, pal.accentLight).rect(20, 18, 3, 2, pal.accentDark);
    p.rect(19, 8, 5, 2, pal.accentDark).rect(20, 8, 3, 1, pal.fabricLight);
    // headset resting on a stand on the far right
    p.rect(28, 10, 1, 10, pal.line).rect(26, 19, 5, 1, pal.line);
    p.rect(26, 8, 5, 2, pal.fabricDark).rect(25, 10, 2, 4, pal.fabric).rect(30, 10, 2, 4, pal.fabric);

    lightDesk(p);
    monitor(p, 17, 9, 9, 9);
    return {
        ...p.done(),
        overlay: (g, x, y, tick, act) => {
            if (act === "empty") return;
            const blink = act === "working" ? tick % 2 === 0 : tick % 6 === 0;
            g.fillStyle = blink ? pal.heart : pal.yellow;
            g.fillRect(x + 2, y + 18, 1, 1);
            // glowing ON-AIR / active tally light on top of the monitor back
            g.fillStyle = blink ? pal.heart : pal.leaf;
            g.fillRect(x + 20, y + 8, 3, 1);
        },
    };
}

/** Data analyst desk (3x2): wide monitor BACK left + tall portrait monitor BACK right + flat chart printout in front of seat + binders. */
function analystDesk(dark: boolean): ItemSprite {
    const pal = C;
    const p = new Painter(48, 34);
    p.box(0, 17, 48, 9, pal.wood, pal.line).rect(1, 19, 46, 1, pal.cloud);
    desktop(p);
    p.box(1, 24, 46, 5, pal.woodShade, pal.line).rect(4, 26, 40, 1, pal.accentLight);
    p.box(2, 29, 4, 5, pal.accentDark, pal.line).box(42, 29, 4, 5, pal.accentDark, pal.line);
    // left wing: wide curved monitor BACK (facing the agent!) with VESA mount & tiny chart sticker
    p.box(1, 8, 15, 11, pal.accent, pal.accentDark).rect(2, 9, 13, 2, pal.accentLight);
    p.rect(6, 12, 5, 4, pal.accentDark).rect(7, 13, 3, 2, pal.cloud);
    p.rect(7, 19, 3, 2, pal.accentDark).rect(5, 21, 7, 1, pal.accentDark);
    // center (x=17..32): flat keyboard + printed colorful bar-chart sheet lying flat on desk (visible from above!)
    p.box(18, 20, 10, 3, pal.accentLight, pal.accentDark);
    p.box(29, 19, 5, 5, pal.cloud, pal.line).px(30, 22, pal.fabric).px(31, 21, pal.sky).px(31, 22, pal.sky).px(32, 20, pal.leaf).px(32, 21, pal.leaf).px(32, 22, pal.leaf);
    // right wing: unmistakable tall VERTICAL (portrait) monitor BACK on VESA arm + standing color-coded binders
    p.box(34, 3, 8, 16, pal.accent, pal.accentDark).rect(35, 4, 6, 2, pal.accentLight);
    p.rect(36, 9, 4, 5, pal.accentDark).rect(37, 10, 2, 3, pal.skyLight);
    p.rect(37, 19, 2, 2, pal.accentDark).rect(35, 21, 6, 1, pal.accentDark);
    p.rect(43, 13, 2, 8, pal.fabric).rect(45, 14, 2, 7, pal.sky).rect(43, 12, 4, 1, pal.line);

    const glowA = "rgba(168, 220, 255, 0.32)";
    const glowB = "rgba(143, 214, 160, 0.32)";
    lightDesk(p);
    monitor(p, 1, 8, 15, 11);
    monitor(p, 34, 3, 8, 16);
    return {
        ...p.done(),
        overlay: (g, x, y, tick, act) => {
            if (act === "empty") return;
            // soft screen light reflecting onto the tabletop behind the monitors + blinking VESA dock LED
            g.fillStyle = act === "working" && tick % 2 === 0 ? glowB : glowA;
            g.fillRect(x + 2, y + 7, 13, 1);
            g.fillRect(x + 35, y + 2, 6, 1);
            g.fillStyle = act === "working" && tick % 2 === 0 ? pal.leaf : pal.sky;
            g.fillRect(x + 8, y + 19, 1, 1);
            g.fillRect(x + 37, y + 19, 1, 1);
        },
    };
}

/** Security desk (3x2): tactical console w/ shield emblem, stacked boxy CCTV monitor BACKS (vents + cables + red beacons), joystick & walkie-talkie. */
function securityDesk(dark: boolean): ItemSprite {
    const pal = C;
    const consoleBody = "#6c5985";
    const consoleTop = "#8670a3";
    const consoleDark = "#4b3b61";
    const casing = "#7c6799";
    const recRed = "#ff4d6d";

    const p = new Painter(48, 36);
    // heavy beveled security console + side vents + shield emblem
    p.box(0, 19, 48, 9, consoleTop, consoleDark).rect(1, 20, 46, 1, pal.accentLight);
    desktop(p, true);
    p.box(1, 26, 46, 8, consoleBody, consoleDark);
    for (let x = 4; x <= 12; x += 2) p.rect(x, 28, 1, 4, consoleDark);
    for (let x = 35; x <= 43; x += 2) p.rect(x, 28, 1, 4, consoleDark);
    p.box(21, 27, 6, 6, pal.accent, consoleDark).rect(23, 29, 2, 2, pal.yellow);
    p.rect(2, 34, 6, 2, consoleDark).rect(40, 34, 6, 2, consoleDark);
    // center flat control deck: joystick + glowing buttons (chibi completely clear!)
    p.box(18, 22, 12, 4, consoleDark, consoleDark).rect(19, 23, 2, 2, pal.sky).rect(22, 23, 2, 2, pal.leaf).rect(25, 23, 2, 2, pal.yellow).rect(28, 22, 1, 3, pal.cloud);
    // helper: chunky industrial CCTV monitor BACK with cooling vent slots + BNC cable nub
    const drawCctvBack = (bx: number, by: number, bw: number, bh: number) => {
        p.box(bx, by, bw, bh, casing, consoleDark);
        p.rect(bx + 2, by + 2, bw - 4, 1, consoleDark).rect(bx + 2, by + 4, bw - 4, 1, consoleDark);
        p.px(bx + bw - 3, by + bh - 2, pal.yellow);
        monitor(p, bx, by, bw, bh);
    };
    // left wing: 2x2 stacked chunky CCTV monitor BACKS + top red alert beacon
    drawCctvBack(1, 5, 8, 7);
    drawCctvBack(9, 5, 8, 7);
    drawCctvBack(1, 12, 8, 8);
    drawCctvBack(9, 12, 8, 8);
    p.rect(2, 19, 14, 1, pal.yellow); // hazard trim strip along console base
    p.box(7, 2, 4, 3, recRed, consoleDark); // top beacon dome
    // right wing: stacked dual CCTV monitor BACKS + top tally beacon + walkie-talkie with antenna
    drawCctvBack(32, 5, 11, 7);
    drawCctvBack(32, 12, 11, 8);
    p.rect(33, 19, 9, 1, pal.yellow);
    p.box(36, 2, 4, 3, recRed, consoleDark);
    p.rect(45, 9, 1, 6, consoleDark).box(43, 14, 4, 7, consoleDark, consoleDark).rect(44, 15, 2, 2, pal.sky).px(44, 18, pal.leaf);

    lightDesk(p);
    return {
        ...p.done(),
        overlay: (g, x, y, tick, act) => {
            if (act === "empty") return;
            const recOn = act === "working" ? tick % 2 === 0 : tick % 4 < 2;
            // flashing red security beacons on top of both CCTV monitor stacks
            g.fillStyle = recOn ? "#ff8fa3" : "#7a1f36";
            g.fillRect(x + 8, y + 3, 2, 1);
            g.fillRect(x + 37, y + 3, 2, 1);
            if (act === "working") {
                // cool blue CCTV screen light spilling above/around monitor backs
                g.fillStyle = "rgba(168, 220, 255, 0.3)";
                g.fillRect(x + 2, y + 4, 14, 1);
                g.fillRect(x + 33, y + 4, 9, 1);
                g.fillStyle = tick % 2 === 0 ? pal.leaf : pal.yellow;
                g.fillRect(x + 19 + (tick % 3) * 3, y + 23, 2, 1);
            }
        },
    };
}

/** Trading desk (3x2): stacked quad-monitor BACKS on VESA spider-arm poles, RGB bias glow, and outward LED stock ticker strip. */
function tradingDesk(dark: boolean): ItemSprite {
    const pal = C;
    const frame = "#564570";
    const frameHi = "#776396";
    const line = "#3a2c4f";
    const chartBg = "#141624";
    const up = "#4ade80";
    const down = "#ff5c7c";

    const p = new Painter(48, 38);
    p.box(0, 21, 48, 9, frameHi, line).rect(1, 22, 46, 1, pal.skyLight);
    desktop(p, true);
    p.box(1, 28, 46, 6, frame, line);
    // outward-facing LED stock ticker strip embedded in front apron!
    p.rect(4, 30, 40, 3, chartBg);
    for (let x = 6; x < 42; x += 4) p.rect(x, 31, 2, 1, x % 8 === 6 ? up : down);
    p.box(2, 33, 4, 5, frameHi, line).box(42, 33, 4, 5, frameHi, line);
    // center: flat keyboard + espresso cup (chibi completely unobstructed!)
    p.box(18, 24, 11, 3, pal.accentLight, line).box(30, 24, 3, 3, pal.cloud, line);
    // helper: sleek thin monitor BACK with VESA spider-arm hub + subtle bias LED strip
    const drawRig = (rx: number) => {
        // central pole + base clamp
        p.rect(rx + 6, 4, 3, 19, line).rect(rx + 4, 22, 7, 1, line);
        // top & bottom ultra-thin monitor backs
        p.box(rx, 3, 15, 8, frame, line).rect(rx + 1, 4, 13, 1, frameHi).rect(rx + 5, 6, 5, 3, frameHi);
        p.box(rx, 12, 15, 8, frame, line).rect(rx + 1, 13, 13, 1, frameHi).rect(rx + 5, 15, 5, 3, frameHi);
        // VESA arm bracket dots
        p.px(rx + 7, 7, up).px(rx + 7, 16, down);
        monitor(p, rx, 3, 15, 8);
        monitor(p, rx, 12, 15, 8);
    };
    drawRig(1);
    drawRig(32);

    lightDesk(p);
    return {
        ...p.done(),
        overlay: (g, x, y, tick, act) => {
            if (act === "empty") return;
            const shift = act === "working" ? tick : Math.floor(tick / 4);
            // scrolling outward LED ticker strip across front apron
            g.fillStyle = chartBg;
            g.fillRect(x + 4, y + 30, 40, 3);
            for (let i = 0; i < 10; i++) {
                const tx = 5 + ((i * 4 + shift) % 38);
                g.fillStyle = (i + shift) % 3 === 0 ? down : up;
                g.fillRect(x + tx, y + 31, 2, 1);
            }
            if (act === "working") {
                // ambient green/red screen & bias-lighting glow peeking around monitor backs
                g.fillStyle = shift % 2 === 0 ? "rgba(74, 222, 128, 0.32)" : "rgba(255, 92, 124, 0.3)";
                g.fillRect(x + 2, y + 2, 13, 1);
                g.fillRect(x + 33, y + 2, 13, 1);
                g.fillStyle = shift % 2 === 0 ? up : down;
                g.fillRect(x + 8, y + 7, 1, 1);
                g.fillRect(x + 39, y + 16, 1, 1);
            }
        },
    };
}

/** Video editing desk (4x2): full-tower PC, dual wide editing monitor BACKS, twin studio speakers, jog wheel & color keyboard, tripod camera, clapperboard. */
function videoDesk(dark: boolean): ItemSprite {
    const pal = C;
    const chassis = "#594875";
    const chassisHi = "#786499";
    const line = "#3a2c4f";
    const recRed = "#ff4d6d";

    const p = new Painter(64, 36);
    // 4-wide studio editing desk with front audio VU meter console strip
    p.box(0, 19, 64, 9, pal.wood, line).rect(1, 20, 62, 1, pal.cloud);
    desktop(p);
    p.box(1, 26, 62, 7, chassis, line).rect(2, 27, 60, 1, chassisHi);
    // front console VU audio bar bay centered on front apron
    p.rect(24, 28, 16, 4, line);
    p.rect(25, 29, 4, 1, pal.leaf).rect(30, 29, 3, 1, pal.yellow).rect(25, 31, 6, 1, pal.leaf).rect(32, 31, 2, 1, pal.yellow);
    p.box(2, 32, 5, 4, chassisHi, line).box(57, 32, 5, 4, chassisHi, line);

    // left wing: big full-tower workstation PC (x=1..9, y=4..23)
    p.box(1, 4, 8, 19, chassis, line).rect(2, 5, 6, 1, chassisHi);
    // PC front mesh & glowing vertical RGB strip + fans
    p.rect(2, 7, 1, 14, pal.sky).rect(4, 7, 4, 4, line).rect(4, 12, 4, 4, line).rect(4, 17, 4, 4, line);
    p.px(5, 8, pal.accent).px(6, 9, pal.accent).px(5, 13, pal.fabric).px(6, 14, pal.fabric).px(7, 6, pal.leaf);
    // left studio monitor speaker (x=10..14)
    p.box(10, 12, 5, 10, chassis, line).rect(11, 13, 3, 3, pal.accentDark).px(12, 14, pal.yellow).rect(11, 17, 3, 3, line).px(12, 18, pal.accentLight);
    // left wide editing monitor BACK (x=15..25) — leaves center chibi x=25..39 clear!
    p.box(15, 8, 10, 10, pal.accent, line).rect(16, 9, 8, 2, pal.accentLight).rect(18, 12, 4, 3, chassisHi);
    p.rect(19, 18, 2, 3, line).rect(17, 21, 6, 1, line);

    // center (x=25..39): flat color-coded editing keyboard + jog wheel + low mic capsule (chibi 100% unobstructed!)
    p.box(25, 22, 10, 3, line, line).rect(26, 23, 2, 1, pal.fabric).rect(28, 23, 2, 1, pal.sky).rect(30, 23, 2, 1, pal.yellow).rect(32, 23, 2, 1, pal.leaf);
    p.box(36, 21, 4, 4, chassisHi, line).rect(37, 22, 2, 2, pal.cloud); // jog wheel
    // low boom mic reaching slightly to edge
    p.rect(23, 20, 2, 1, line).rect(24, 19, 2, 2, chassis);

    // right wing: right wide reference monitor BACK (x=40..50) + studio speaker (x=51..55)
    p.box(40, 8, 10, 10, pal.accent, line).rect(41, 9, 8, 2, pal.accentLight).rect(43, 12, 4, 3, chassisHi);
    p.rect(44, 18, 2, 3, line).rect(42, 21, 6, 1, line);
    p.box(51, 12, 5, 10, chassis, line).rect(52, 13, 3, 3, pal.accentDark).px(53, 14, pal.yellow).rect(52, 17, 3, 3, line).px(53, 18, pal.accentLight);
    // cinema camera on mini tripod (x=56..63) with round dark lens + red tally light!
    p.rect(58, 16, 1, 5, line).rect(60, 16, 1, 5, line).px(57, 20, line).px(61, 20, line);
    p.box(56, 10, 7, 6, chassis, line).rect(58, 11, 3, 4, line).px(59, 12, pal.skyLight); // lens glint
    p.rect(58, 8, 3, 2, line).px(59, 8, recRed); // tally light
    // black-and-white film clapperboard tucked on right front apron corner!
    p.box(53, 25, 8, 6, line, line).rect(54, 26, 6, 1, pal.cloud).px(55, 26, line).px(57, 26, line).px(59, 26, line).rect(54, 28, 6, 2, chassisHi);

    lightDesk(p);
    monitor(p, 15, 8, 10, 10);
    monitor(p, 40, 8, 10, 10);
    return {
        ...p.done(),
        overlay: (g, x, y, tick, act) => {
            if (act === "empty") return;
            const recOn = act === "working" ? tick % 2 === 0 : tick % 4 < 2;
            // blinking red tally light on tripod camera
            g.fillStyle = recOn ? recRed : "#5c1b2c";
            g.fillRect(x + 59, y + 8, 1, 1);
            // pulsing RGB strip on big workstation PC
            const pcColors = [pal.sky, pal.fabric, pal.accentLight, pal.leaf];
            g.fillStyle = act === "working" ? pcColors[tick % pcColors.length]! : pal.sky;
            g.fillRect(x + 2, y + 7, 1, 14);
            if (act === "working") {
                // subtle screen glow above both monitor backs
                g.fillStyle = "rgba(168, 220, 255, 0.28)";
                g.fillRect(x + 16, y + 7, 8, 1);
                g.fillRect(x + 41, y + 7, 8, 1);
                // bouncing front VU audio meter bars
                g.fillStyle = line;
                g.fillRect(x + 24, y + 28, 16, 4);
                const l1 = 4 + ((tick * 3) % 8);
                const l2 = 5 + ((tick * 2 + 3) % 8);
                g.fillStyle = pal.leaf;
                g.fillRect(x + 25, y + 29, Math.min(l1, 7), 1);
                g.fillRect(x + 25, y + 31, Math.min(l2, 7), 1);
                if (l1 > 7) {
                    g.fillStyle = pal.yellow;
                    g.fillRect(x + 32, y + 29, Math.min(l1 - 7, 4), 1);
                }
                if (l2 > 7) {
                    g.fillStyle = l2 > 10 ? recRed : pal.yellow;
                    g.fillRect(x + 32, y + 31, Math.min(l2 - 7, 5), 1);
                }
            }
        },
    };
}

/** Executive desk (4x2): grand 4-wide paneled desk; flat blotter + folio in front of seat (x=32), banker's lamp + trays left, laptop back + trophy + bonsai right. */
function executiveDesk(dark: boolean): ItemSprite {
    const pal = C;
    const gold = "#f6c958";
    const goldDark = "#b88424";

    const p = new Painter(64, 34);
    p.box(0, 17, 64, 9, pal.wood, pal.line).rect(1, 19, 62, 1, pal.cloud);
    desktop(p);
    p.box(1, 24, 62, 9, pal.woodShade, pal.line);
    p.box(3, 25, 14, 7, pal.woodDark, pal.line).rect(5, 27, 10, 3, pal.woodShade);
    p.box(19, 25, 26, 7, pal.woodDark, pal.line).rect(21, 26, 22, 5, pal.woodShade);
    p.box(47, 25, 14, 7, pal.woodDark, pal.line).rect(49, 27, 10, 3, pal.woodShade);
    // outward-facing gold nameplate centered on front
    p.box(25, 27, 14, 4, gold, goldDark).rect(27, 28, 10, 1, pal.cloud).rect(28, 29, 8, 1, goldDark);
    p.rect(2, 32, 15, 2, pal.line).rect(47, 32, 15, 2, pal.line);
    // left wing: classic banker's lamp + stacked inbox trays
    p.rect(5, 20, 6, 2, goldDark).rect(7, 12, 2, 8, gold);
    p.box(3, 9, 10, 5, pal.leaf, pal.leafDark).rect(4, 13, 8, 1, pal.yellow);
    p.box(14, 18, 7, 4, pal.accent, pal.accentDark).rect(15, 17, 5, 2, pal.cloud);
    p.box(14, 14, 7, 4, pal.accent, pal.accentDark).rect(15, 13, 5, 2, pal.cloud);
    // center (x=24..40): flat executive blotter mat + flat portfolio + brass pen stand (chibi 100% unobstructed!)
    p.rect(24, 19, 16, 4, pal.accentDark).rect(25, 20, 14, 2, pal.accent).rect(28, 20, 8, 2, pal.cloud);
    p.rect(41, 18, 2, 3, goldDark).px(41, 17, pal.fabric).px(42, 17, pal.sky);
    // right wing: slim laptop BACK (offset right of seat!) + golden trophy cup + mini bonsai
    p.box(43, 13, 9, 7, pal.cloud, pal.line).rect(44, 19, 7, 2, pal.accentLight).px(47, 16, pal.fabric);
    p.rect(52, 19, 5, 2, goldDark).rect(54, 16, 1, 3, gold);
    p.box(52, 11, 6, 5, gold, goldDark).rect(53, 12, 2, 2, pal.cloud).px(51, 13, gold).px(58, 13, gold);
    p.box(58, 16, 5, 5, pal.trim, pal.trimDark).rect(59, 13, 3, 3, pal.leaf).px(60, 12, pal.leafDark);

    const glow = "rgba(255, 232, 150, 0.34)";
    lightDesk(p);
    monitor(p, 43, 13, 9, 7);
    return {
        ...p.done(),
        overlay: (g, x, y, tick, act) => {
            if (act === "empty") return;
            g.fillStyle = glow;
            g.fillRect(x + 3, y + 14, 10, 4);
            g.fillRect(x + 2, y + 18, 12, 3);
            if (act === "working") {
                const gx = 26 + ((tick * 2) % 11);
                g.fillStyle = pal.cloud;
                g.fillRect(x + gx, y + 28, 2, 1);
                if (tick % 4 === 0) g.fillRect(x + 53, y + 12, 2, 1);
            }
        },
    };
}

function table(): Sprite {
    const p = new Painter(32, 32);
    p.box(2, 6, 28, 15, C.wood, C.line).rect(4, 8, 24, 1, C.cloud);
    p.box(3, 19, 26, 4, C.woodShade, C.line);
    p.box(5, 22, 3, 8, C.woodDark, C.line).box(24, 22, 3, 8, C.woodDark, C.line);
    // tea for two and a plate of cookies
    p.box(7, 9, 5, 5, C.accentLight, C.line).px(12, 11, C.line);
    p.box(20, 9, 5, 5, C.skyLight, C.line).px(19, 11, C.line);
    p.box(12, 13, 8, 4, C.cloud, C.line).px(14, 14, C.yellow).px(16, 14, C.yellow).px(15, 15, C.yellow);
    bevel(p, 3, 7, 26, 12);
    p.rect(4, 20, 24, 1, "#80384655").rect(6, 23, 20, 2, "#30133433");
    for (const x of [8, 21]) p.rect(x, 10, 3, 1, C.woodDark).rect(x, 14, 5, 1, "#30133433");
    contact(p, 4, 31, 26, 5);
    return p.done();
}

function plant(): Sprite {
    const p = new Painter(16, 32);
    p.map(0, 10, LEAVES, leafInk);
    p.box(3, 22, 10, 10, C.trim, C.trimDark).rect(2, 21, 12, 3, C.fabricLight).rect(2, 23, 12, 1, C.trimDark);
    p.map(6, 26, HEART, { h: C.cloud });
    bevel(p, 4, 24, 8, 7);
    contact(p, 2, 32, 14);
    return p.done();
}

function tallPlant(): Sprite {
    const p = new Painter(32, 48);
    // a trunk into the pot so the leaves don't float above it
    p.rect(15, 18, 2, 12, C.leafDark);
    p.map(0, 13, LEAVES, leafInk).map(15, 11, LEAVES, leafInk).map(7, 6, LEAVES, leafInk).map(8, 22, LEAVES, leafInk);
    p.box(8, 30, 16, 16, C.accent, C.accentDark).rect(7, 29, 18, 3, C.accentLight).rect(7, 31, 18, 1, C.accentDark);
    p.map(13, 36, HEART_BIG, { h: C.cloud });
    bevel(p, 9, 32, 14, 13);
    contact(p, 7, 47, 21, 4);
    return p.done();
}

function shelf(): Sprite {
    const p = new Painter(32, 32);
    p.box(1, 3, 30, 27, C.woodShade, C.line);
    const books = [C.fabric, C.accent, C.sky, C.yellow, C.leaf, C.fabricLight, C.accentDark];
    for (const [y, seed] of [[5, 0], [14, 3]] as const) {
        let x = 3;
        for (let i = 0; x < 28; i++) {
            const bw = 2 + ((i + seed) % 2);
            const bh = 6 + ((i * 2 + seed) % 3);
            p.rect(x, y + 8 - bh, bw, bh, books[(i + seed) % books.length]!);
            p.rect(x, y + 8 - bh, 1, bh, "#ffffff55").px(x, y + 6, C.cloud);
            x += bw + (i % 3 === 2 ? 1 : 0);
        }
        p.rect(2, y + 8, 28, 1, C.line);
    }
    p.box(4, 22, 7, 6, C.trim, C.trimDark).map(3, 18, ["..g.g...", ".gGgGg..", "..gGg..."], leafInk);
    p.map(20, 23, HEART_BIG, { h: C.fabric });
    p.box(0, 1, 32, 5, C.wood, C.line).rect(2, 2, 26, 1, C.cloud);
    p.rect(2, 6, 28, 2, "#3b173655").rect(28, 5, 2, 24, "#3b173644");
    contact(p, 1, 31, 31, 4);
    return p.done();
}

function painting(): Sprite {
    const p = new Painter(32, 32);
    p.box(2, 5, 28, 19, C.accentLight, C.accentDark);
    p.rect(4, 7, 24, 15, C.skyLight).rect(4, 16, 24, 6, C.sky);
    p.map(7, 9, ["..cc....", ".cccc.cc", "cccccccc"], { c: C.cloud }).map(18, 11, HEART_BIG, { h: C.fabric });
    bevel(p, 3, 6, 26, 17);
    contact(p, 3, 26, 28);
    return p.done();
}

function clock(): Sprite {
    const p = new Painter(16, 32);
    p.box(2, 7, 12, 12, C.fabricLight, C.fabricDark).box(3, 8, 10, 10, C.cloud, C.fabricLight);
    p.rect(7, 10, 2, 4, C.ink).rect(8, 13, 3, 1, C.ink).px(4, 12, C.fabric).px(11, 12, C.fabric).px(7, 9, C.fabric);
    bevel(p, 3, 8, 10, 10);
    contact(p, 3, 20, 12);
    return p.done();
}

function windowArt(): ItemSprite {
    const p = new Painter(32, 32);
    // clear glass: the real sky behind the page shows through it
    const pane = { x: 4, y: 6, w: 24, h: 17 };
    p.box(2, 4, 28, 21, C.cloud, C.line);
    p.g.clearRect(pane.x, pane.y, pane.w, pane.h);
    glaze(p, pane, PASTEL_GLASS);
    p.rect(15, 6, 2, 17, C.cloud).rect(4, 14, 24, 1, C.cloud);
    // curtains and a sill
    p.rect(0, 2, 32, 2, C.accentDark);
    p.rect(1, 4, 5, 22, C.fabricLight).rect(3, 4, 1, 22, C.fabric).rect(26, 4, 5, 22, C.fabricLight).rect(28, 4, 1, 22, C.fabric);
    p.box(0, 24, 32, 4, C.wood, C.line);
    p.rect(pane.x, pane.y, pane.w, 2, "#3c32652b").rect(17, pane.y, 1, pane.h, "#3c326544");
    p.rect(2, 25, 27, 1, "#fffde6b0").rect(3, 28, 28, 2, "#31193538");
    return { ...p.done(), holes: [pane] };
}

function door(): Sprite {
    const p = new Painter(16, 32);
    p.rect(0, 3, 16, 29, C.line);
    p.box(1, 4, 14, 28, C.fabricLight, C.fabricDark).box(4, 7, 8, 7, C.skyLight, C.fabricDark);
    p.map(6, 18, HEART, { h: C.fabric }).px(12, 22, C.yellow).px(12, 23, C.trimDark);
    bevel(p, 1, 4, 14, 27);
    p.rect(2, 5, 12, 1, "#30143340").rect(1, 30, 14, 2, "#26173770");
    p.rect(11, 24, 3, 1, "#42213288").px(12, 22, "#fff5ab");
    return p.done();
}

function elevator(): ItemSprite {
    const cab = new Painter(32, 32);
    cab.rect(6, 10, 20, 22, C.woodShade);
    cab.rect(8, 12, 16, 17, C.wood);
    // cozy ceiling lamp, pastel handrail, threshold
    cab.rect(9, 10, 14, 2, C.yellow);
    cab.rect(7, 21, 18, 2, C.trimDark).rect(7, 21, 18, 1, C.trim);
    cab.rect(6, 29, 20, 3, C.woodDark).rect(6, 31, 20, 1, C.line);
    const cabSp = cab.done();

    const makeDoor = (left: boolean): Sprite => {
        const d = new Painter(10, 22);
        d.rect(0, 0, 10, 22, C.fabricLight);
        d.rect(left ? 1 : 2, 1, 2, 20, C.cloud);
        d.rect(left ? 7 : 2, 1, 2, 20, C.fabric);
        d.rect(left ? 9 : 0, 0, 1, 22, C.fabricDark);
        d.rect(0, 0, 10, 1, C.fabricDark).rect(0, 21, 10, 1, C.line);
        if (left) d.map(3, 9, HEART, { h: C.cloud });
        d.rect(0, 1, 10, 2, "#20183342").rect(0, 19, 10, 2, "#20183330");
        for (let i = 0; i < 4; i++) d.rect(6 - i * 2, 5 + i, 4, 1, "#ffffff55");
        return d.done();
    };
    const doorL = makeDoor(true);
    const doorR = makeDoor(false);

    const frame = new Painter(32, 32);
    frame.rect(2, 3, 28, 7, C.accentDark).rect(3, 4, 26, 5, C.accent).rect(3, 4, 26, 1, C.accentLight);
    frame.rect(2, 10, 4, 22, C.accentDark).rect(3, 10, 2, 22, C.accent).rect(5, 10, 1, 22, C.line);
    frame.rect(26, 10, 4, 22, C.accentDark).rect(27, 10, 2, 22, C.accent).rect(26, 10, 1, 22, C.line);
    // top floor indicator box
    frame.rect(11, 5, 10, 3, C.line).rect(12, 6, 8, 1, C.accentDark).rect(15, 6, 2, 1, C.yellow);
    // call buttons on right jamb
    frame.rect(27, 18, 2, 5, C.line).px(27, 19, C.yellow).px(27, 21, C.cloud);
    lightLift(cab, frame);
    const frameSp = frame.done();

    const closed = new Painter(32, 32)
        .image(cabSp.img, 0, 0)
        .image(doorL.img, 6, 10)
        .image(doorR.img, 16, 10)
        .image(frameSp.img, 0, 0)
        .done();

    return {
        ...closed,
        elevator: { cab: cabSp, doorL, doorR, frame: frameSp, openX: 6, openY: 10, openW: 20, openH: 22, slide: 9, indicator: C.heart },
    };
}

function board(): Sprite {
    const p = new Painter(32, 32);
    p.box(1, 4, 30, 21, C.cloud, C.line);
    const notes = [C.fabricLight, C.yellow, C.skyLight, C.accentLight, C.leaf, C.fabric];
    notes.forEach((n, i) => p.rect(4 + (i % 3) * 8, 7 + Math.floor(i / 3) * 8, 6, 6, n));
    p.rect(4, 22, 12, 1, C.accent).rect(2, 25, 28, 2, C.accentDark).rect(6, 24, 4, 1, C.heart);
    bevel(p, 2, 5, 28, 19);
    contact(p, 2, 29, 30);
    return p.done();
}

function bin(): Sprite {
    const p = new Painter(16, 16);
    p.box(4, 5, 8, 10, C.fabricLight, C.fabricDark).rect(3, 4, 10, 2, C.fabricDark).map(5, 8, HEART, { h: C.cloud });
    bevel(p, 5, 6, 6, 8);
    p.rect(4, 4, 8, 1, C.ink);
    contact(p, 3, 16, 12);
    return p.done();
}

/** The whole office's art, for light or dark mode. */
export async function loadPastelKit(scheme: Scheme): Promise<StyleKit> {
    const pal = C;
    const couchInk: CouchInk = { line: C.fabricDark, back: C.fabric, backLit: C.fabricLight, seat: C.fabricLight, seatLit: C.cloud, arm: C.fabric, shadow: "rgba(20, 16, 30, 0.14)" };
    const dark = false;
    const counters = counterArt(KITCHEN_PASTEL);
    const art = {
        desk: desk(),
        itDesk: itDesk(dark),
        studyDesk: studyDesk(dark),
        researchDesk: researchDesk(dark),
        commsDesk: commsDesk(),
        analystDesk: analystDesk(dark),
        securityDesk: securityDesk(dark),
        tradingDesk: tradingDesk(dark),
        videoDesk: videoDesk(dark),
        executiveDesk: executiveDesk(dark),
        ceo_desk: ceoDeskArt(CEO_PASTEL, scheme === "dark"),
        sofa: couchArt(0, couchInk),
        table: table(),
        plant: plant(),
        tallPlant: tallPlant(),
        shelf: shelf(),
        painting: painting(),
        clock: clock(),
        window: windowArt(),
        door: door(),
        elevator: elevator(),
        board: board(),
        bin: bin(),
        cushion: cushionArt(GEAR_PASTEL, 0),
        printer: printerArt(GEAR_PASTEL),
        aquarium: aquariumArt(GEAR_PASTEL),
        rack: rackArt(GEAR_PASTEL),
        ...leisureArt(LEISURE_PASTEL),
        ...kitchenArt(KITCHEN_PASTEL),
        counter: counters.white,
        ...lampArt(LEISURE_PASTEL.line),
        partition: partitionArt(0, PASTEL_GLASS, { frame: C.wallCapLine, hi: C.cloud }),
    };
    const floors = new Map<string, Sprite>();
    const walls = new Map<number, Sprite>();
    const glass = new Map<number, ItemSprite>();
    const cushions = [0, 1].map((n) => cushionArt(GEAR_PASTEL, n));
    const couches = [0, 1, 2, 3].map((r) => couchArt(r, couchInk));
    const partitions = [art.partition, partitionArt(1, PASTEL_GLASS, { frame: C.wallCapLine, hi: C.cloud })];
    const desks = new Map<string, ItemSprite>();
    const chairs = new Map<ChairKind, Sprite>();
    const day: StyleKit = {
        floor(kind, col, row) {
            const key = `${kind}:${kind === FLOOR_REST ? (col + row) % 2 : 0}`;
            if (!floors.has(key)) floors.set(key, floor(kind, col, row));
            return floors.get(key)!;
        },
        wall(mask, floorBelow) {
            const key = mask * 2 + (floorBelow ? 1 : 0);
            if (!walls.has(key)) walls.set(key, wall(mask, floorBelow));
            return walls.get(key)!;
        },
        glassWall(mask, floorBelow) {
            const key = mask * 2 + (floorBelow ? 1 : 0);
            if (!glass.has(key)) glass.set(key, floorBelow ? glassWall(wall(mask, true), mask, { top: 5, bottom: 28, frame: C.wallCapLine, look: PASTEL_GLASS }) : glassTop(wall(mask, false), mask, 1, PASTEL_GLASS));
            return glass.get(key)!;
        },
        item(it) {
            if (it.kind === "partition") return partitions[rotOf(it)]!;
            if (it.kind === "sofa") return couches[rotOf(it)]!;
            if (it.kind === "cushion") return cushions[(it.col + it.row) % 2]!;
            if (it.kind === "counter") return counters[finishOf(it)];
            const base = art[it.kind];
            if (!isDeskKind(it.kind)) return base;
            const ch = chairOf(it);
            if (!ch) return base;
            const key = `${it.kind}:${ch}`;
            if (!desks.has(key)) {
                desks.set(key, { ...base, back: chairSprite(ch, DESK_SEAT[it.kind].x, base.w, base.h, dark) });
            }
            return desks.get(key)!;
        },
        chair(kind) {
            if (!chairs.has(kind)) {
                chairs.set(kind, new Painter(24, 24).image(chairSprite(kind, 12, 24, 34, dark).img, 0, 0).done());
            }
            return chairs.get(kind)!;
        },
    };
    return scheme === "dark" ? nightKit(day) : day;
}

export const PASTEL_TOKENS: Record<Scheme, StyleTokens> = {
    light: { backdrop: "#ffe9f4", font: PIXEL_FONT, ink: LIGHT.ink, bubble: "#fff7fb", bubbleEdge: "#e9a9cb", alert: "#fff0a6", alertInk: LIGHT.ink, bubbleShape: "stepped", textCase: "none", label: LIGHT.fabricLight, labelInk: LIGHT.ink },
    dark: { backdrop: "#1a1222", font: PIXEL_FONT, ink: "#f6ecff", bubble: "#2d2240", bubbleEdge: "#a8487a", alert: "#ffe08a", alertInk: "#3a2a1c", bubbleShape: "stepped", textCase: "none", label: "#5a43a3", labelInk: "#f6ecff" },
};
