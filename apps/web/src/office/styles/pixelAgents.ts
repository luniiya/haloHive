// "Pixel Agents": the office in the look of pixel-agents (github.com/pixel-agents-hq/pixel-agents, MIT,
// assets under /office/pixel-agents with their license). Grayscale floors and walls are colorized per scheme
// the way pixel-agents does it; furniture PNGs receive the same lighting as painted sprites.

import { chairOf, DESK_SEAT, finishOf, FLOOR_KITCHEN, isDeskKind, rotOf, type ChairKind, type Item } from "../officeModel";
import { glassTop, glassWall, glaze, PIXEL_GLASS } from "../glass";
import { COUCH_BLUE, couchArt } from "../couch";
import { aquariumArt, cushionArt, GEAR_PIXEL, printerArt, rackArt } from "../gear";
import { CEO_PIXEL, ceoDeskArt } from "../ceoDesk";
import { counterArt, KITCHEN_PIXEL, kitchenArt, kitchenTile, PIXEL_TILES } from "../kitchen";
import { LEISURE_PIXEL, leisureArt } from "../leisure";
import { lampArt } from "../lamps";
import { partitionArt } from "../partition";
import { canvas, loadImage, Painter, type Sprite } from "../paint";
import { bevel, contact, desktop, lightChair, lightDesk, lightLift, monitor } from "./night";
import type { ItemSprite, Scheme, StyleKit, StyleTokens } from "./types";

const BASE = "/office/pixel-agents/";
/** First row of a wall face below its cap, where a glass wall's pane starts. */
const GLASS_TOP = 8;

/** Photoshop-style colorize, as in pixel-agents: luminance, then contrast, then brightness, then hsl(h, s, l). */
export type Hsbc = { h: number; s: number; b: number; c: number };

export function colorizePixel(r: number, g: number, b: number, color: Hsbc): [number, number, number] {
    let l = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    if (color.c) l = 0.5 + (l - 0.5) * ((100 + color.c) / 100);
    if (color.b) l += color.b / 200;
    l = Math.max(0, Math.min(1, l));
    return hslToRgb(color.h, color.s / 100, l);
}

export function hslToRgb(h: number, s: number, l: number): [number, number, number] {
    const c = (1 - Math.abs(2 * l - 1)) * s;
    const hp = h / 60;
    const x = c * (1 - Math.abs((hp % 2) - 1));
    const [r, g, b] = hp < 1 ? [c, x, 0] : hp < 2 ? [x, c, 0] : hp < 3 ? [0, c, x] : hp < 4 ? [0, x, c] : hp < 5 ? [x, 0, c] : [c, 0, x];
    const m = l - c / 2;
    const to = (v: number) => Math.max(0, Math.min(255, Math.round((v + m) * 255)));
    return [to(r), to(g), to(b)];
}

/** A colorized copy of part of an image. */
function colorized(img: HTMLImageElement, sx: number, sy: number, w: number, h: number, color: Hsbc): Sprite {
    const { c, g } = canvas(w, h);
    g.drawImage(img, sx, sy, w, h, 0, 0, w, h);
    const data = g.getImageData(0, 0, w, h);
    const d = data.data;
    for (let i = 0; i < d.length; i += 4) {
        if (!d[i + 3]) continue;
        [d[i], d[i + 1], d[i + 2]] = colorizePixel(d[i]!, d[i + 1]!, d[i + 2]!, color);
    }
    g.putImageData(data, 0, 0);
    return { img: c, w, h };
}

// Shadow anchors follow the visible feet, excluding transparent PNG padding.
function asSprite(img: HTMLImageElement, x: number, bottom: number, width: number): Sprite {
    const p = new Painter(img.width, img.height).image(img);
    contact(p, x, bottom, width, 4);
    return p.done();
}

function table(img: HTMLImageElement): Sprite {
    const p = new Painter(32, 32).image(img);
    bevel(p, 3, 7, 26, 17);
    p.rect(5, 10, 10, 1, "#ffe19940").rect(17, 12, 8, 1, "#793c202d");
    p.rect(11, 18, 12, 1, "#ffe19933").rect(6, 20, 7, 1, "#793c202d");
    p.rect(4, 25, 24, 1, "#40132166").rect(5, 27, 1, 3, "#ffcd8577");
    contact(p, 3, 32, 29, 5);
    return p.done();
}

function shelf(img: HTMLImageElement): Sprite {
    const p = new Painter(32, 32);
    p.box(0, 3, 32, 5, "#a27047", "#351f19").rect(2, 4, 26, 1, "#efbf87");
    p.image(img).rect(1, 6, 30, 2, "#32162c55").rect(29, 6, 2, 17, "#24132366");
    p.rect(2, 14, 28, 1, "#ffdc9266").rect(2, 16, 28, 1, "#31163255");
    contact(p, 1, 26, 31, 4);
    return p.done();
}

/** Floor and wall colors per scheme. Dark is pixel-agents' own default; light is the same room by day. */
const COLORS: Record<Scheme, { work: Hsbc; wall: Hsbc }> = {
    dark: { work: { h: 25, s: 48, b: -43, c: -88 }, wall: { h: 214, s: 30, b: -100, c: -55 } },
    light: { work: { h: 30, s: 45, b: 18, c: -80 }, wall: { h: 214, s: 22, b: -2, c: -55 } },
};

/** Rest area: a quiet sage carpet with a fine weave. */
function carpet(dark: boolean): Sprite {
    const [base, hi, lo] = dark ? ["#2f4a45", "#355249", "#2a433f"] : ["#9dbbaa", "#a7c4b3", "#93b1a1"];
    const p = new Painter(16, 16).rect(0, 0, 16, 16, base);
    for (let y = 0; y < 16; y += 2) for (let x = (y / 2) % 2; x < 16; x += 4) p.px(x, y, hi).px((x + 2) % 16, y + 1, lo);
    return p.done();
}

/** Draws any interchangeable chair style centered at `cx` on a `w x h` back-layer canvas (bottom-aligned to 32px desk). */
function chairSprite(kind: ChairKind, cx: number, w: number, h: number, dark: boolean): Sprite {
    const line = "#1b1f2b";
    const dy = h - 32;
    const x0 = Math.round(cx);
    const p = new Painter(w, h);

    if (kind === "wooden") {
        const wood = dark ? "#9a6c43" : "#c6925e";
        const woodHi = dark ? "#b58458" : "#dfb07e";
        const woodDark = dark ? "#6e4a2c" : "#8f643c";
        const cushion = dark ? "#4a668a" : "#6a8db8";
        p.box(x0 - 6, dy + 4, 12, 10, wood, line).rect(x0 - 4, dy + 6, 8, 6, woodHi);
        p.rect(x0 - 2, dy + 6, 1, 6, woodDark).rect(x0 + 1, dy + 6, 1, 6, woodDark);
        p.box(x0 - 6, dy + 13, 12, 5, cushion, line);
        p.rect(x0 - 5, dy + 18, 2, 3, line).rect(x0 + 3, dy + 18, 2, 3, line);
    } else if (kind === "library") {
        const pad = dark ? "#2e5e4e" : "#3a7a64";
        const woodDark = dark ? "#5e3e24" : "#7c5534";
        p.box(x0 - 7, dy + 3, 14, 11, pad, line).rect(x0 - 5, dy + 5, 10, 7, "#4b9178");
        p.box(x0 - 8, dy + 11, 3, 5, woodDark, line).box(x0 + 5, dy + 11, 3, 5, woodDark, line);
        p.box(x0 - 7, dy + 13, 14, 5, pad, line);
        p.rect(x0 - 1, dy + 18, 2, 3, line).rect(x0 - 4, dy + 20, 8, 1, line);
    } else if (kind === "task") {
        const accent = dark ? "#0284c7" : "#38bdf8";
        p.box(x0 - 5, dy + 5, 10, 9, accent, line).rect(x0 - 3, dy + 7, 6, 5, "#7dd3fc");
        p.box(x0 - 5, dy + 13, 10, 5, accent, line);
        p.rect(x0 - 1, dy + 18, 2, 3, line).rect(x0 - 4, dy + 20, 8, 1, line);
    } else if (kind === "mesh") {
        p.box(x0 - 6, dy + 2, 12, 12, "#2d3748", line).rect(x0 - 4, dy + 4, 8, 8, "#4a5568");
        for (let y = dy + 5; y <= dy + 11; y += 2) p.rect(x0 - 4, y, 8, 1, "#718096");
        p.rect(x0 - 7, dy + 11, 2, 5, line).rect(x0 + 5, dy + 11, 2, 5, line);
        p.box(x0 - 6, dy + 13, 12, 5, "#2d3748", line);
        p.rect(x0 - 1, dy + 18, 2, 3, line).rect(x0 - 4, dy + 20, 8, 1, line);
    } else if (kind === "command") {
        const steel = dark ? "#2b3342" : "#4a5568";
        const steelHi = dark ? "#3f4a5e" : "#64748b";
        p.box(x0 - 6, dy + 1, 12, 13, steel, line).rect(x0 - 4, dy + 3, 8, 9, steelHi).rect(x0 - 3, dy + 2, 6, 2, "#38bdf8");
        p.rect(x0 - 7, dy + 11, 2, 5, line).rect(x0 + 5, dy + 11, 2, 5, line);
        p.box(x0 - 6, dy + 13, 12, 5, steel, line);
        p.rect(x0 - 1, dy + 18, 2, 3, line);
    } else if (kind === "racing") {
        const frame = dark ? "#222938" : "#384152";
        const frameHi = dark ? "#343e54" : "#525e75";
        p.box(x0 - 7, dy + 0, 14, 14, frame, line).rect(x0 - 5, dy + 2, 10, 10, frameHi);
        p.rect(x0 - 1, dy + 2, 2, 10, "#ef4444").rect(x0 - 7, dy + 4, 2, 8, "#b91c1c").rect(x0 + 5, dy + 4, 2, 8, "#b91c1c");
        p.box(x0 - 7, dy + 13, 14, 5, frame, line);
        p.rect(x0 - 1, dy + 18, 2, 3, line);
    } else if (kind === "throne") {
        const leather = dark ? "#2a3142" : "#3b4358";
        const leatherHi = dark ? "#3c465e" : "#515c78";
        const woodDark = dark ? "#3f2014" : "#542d1c";
        const gold = "#f5c542";
        const goldDark = "#a87918";
        const top = Math.max(0, dy - 2);
        p.box(x0 - 9, top, 18, dy + 14 - top, leather, line).rect(x0 - 7, top + 2, 14, dy + 10 - top, leatherHi);
        p.px(x0 - 3, top + 5, line).px(x0 + 2, top + 5, line).px(x0 - 1, top + 8, line);
        p.rect(x0 - 4, top + 1, 8, 1, gold);
        p.box(x0 - 11, dy + 9, 4, 7, woodDark, line).box(x0 + 7, dy + 9, 4, 7, woodDark, line);
        p.box(x0 - 9, dy + 13, 18, 5, leather, line);
        p.rect(x0 - 1, dy + 18, 2, 3, goldDark);
    } else {
        const fill = dark ? "#384158" : "#44506b";
        const hi = dark ? "#4e5a78" : "#5e6d8f";
        const arm = dark ? "#272d3d" : "#2f3648";
        p.box(x0 - 5, dy + 3, 10, 11, fill, line).rect(x0 - 3, dy + 5, 6, 7, hi);
        p.rect(x0 - 6, dy + 11, 2, 5, arm).rect(x0 + 4, dy + 11, 2, 5, arm);
        p.box(x0 - 5, dy + 13, 10, 5, fill, line);
        p.rect(x0 - 1, dy + 18, 2, 3, line).rect(x0 - 4, dy + 20, 8, 1, line);
    }
    lightChair(p, kind, x0, line, "#667991", 5);
    return p.done();
}

/** 2-wide desk cut from pixel-agents' 48x32 DESK_FRONT, with PC_BACK offset to the right so the seated agent stays clearly visible. */
function makeDesk(deskFront: HTMLImageElement, pcBack: HTMLImageElement): ItemSprite {
    const p = new Painter(32, 32);
    p.g.drawImage(deskFront, 0, 11, 16, 5, 0, 15, 16, 5);
    p.g.drawImage(deskFront, 32, 11, 16, 5, 16, 15, 16, 5);
    p.g.drawImage(deskFront, 0, 20, 16, 12, 0, 20, 16, 12);
    p.g.drawImage(deskFront, 32, 20, 16, 12, 16, 20, 16, 12);
    desktop(p);
    p.rect(4, 19, 9, 3, "#2b3040").rect(5, 20, 7, 1, "#d8dde8");
    p.image(pcBack, 14, 1);
    lightDesk(p);
    monitor(p, 15, 7, 14, 12);
    return p.done();
}

/** IT desk (2x2): modern sibling to Retro desk — sleek metal-leg desk, flat keyboard, slim modern flatscreen BACK + compact PC tower. */
function itDesk(dark: boolean): ItemSprite {
    const line = "#1b1f2b";
    const top = dark ? "#8a5f3d" : "#c9925f";
    const topHi = dark ? "#a67650" : "#e0ad7a";
    const metal = dark ? "#334155" : "#64748b";
    const tower = "#1e293b";

    const p = new Painter(32, 32);
    p.box(0, 15, 32, 8, top, line).rect(1, 16, 30, 1, topHi);
    desktop(p);
    p.rect(4, 21, 9, 1, topHi).rect(18, 22, 7, 1, topHi);
    p.rect(1, 22, 30, 2, dark ? "#6b472c" : "#a5744a").rect(1, 23, 30, 1, line);
    p.rect(2, 24, 3, 8, metal).rect(2, 24, 1, 8, line).rect(27, 24, 3, 8, metal).rect(29, 24, 1, 8, line);
    p.rect(5, 29, 22, 1, line);
    // flat slim keyboard + mousepad in front of seat (x=3..15)
    p.box(3, 18, 10, 3, "#1e293b", line).rect(4, 19, 8, 1, "#cbd5e1");
    p.rect(13, 19, 2, 2, "#38bdf8");
    // sleek thin modern flatscreen monitor BACK on slim stand (facing the agent!)
    p.box(15, 9, 11, 8, "#334155", line).rect(16, 10, 9, 1, "#64748b").rect(19, 12, 3, 2, "#94a3b8");
    p.rect(20, 17, 2, 3, "#64748b").rect(18, 20, 6, 1, line);
    // compact modern PC tower on far right with vertical RGB/status strip
    p.box(26, 10, 6, 11, tower, line).rect(27, 11, 1, 9, "#38bdf8").px(29, 12, "#4ade80").rect(28, 15, 3, 4, "#0f172a");

    const glow = dark ? "rgba(56, 189, 248, 0.3)" : "rgba(56, 189, 248, 0.25)";
    lightDesk(p);
    monitor(p, 15, 9, 11, 8);
    return {
        ...p.done(),
        overlay: (g, x, y, tick, act) => {
            if (act === "empty") return;
            g.fillStyle = glow;
            g.fillRect(x + 16, y + 8, 9, 1);
            const strip = ["#38bdf8", "#a855f7", "#4ade80", "#f472b6"];
            g.fillStyle = act === "working" ? strip[tick % strip.length]! : "#38bdf8";
            g.fillRect(x + 27, y + 11, 1, 9);
            g.fillStyle = act === "working" && tick % 2 === 0 ? "#facc15" : "#4ade80";
            g.fillRect(x + 29, y + 12, 1, 1);
        },
    };
}

/** Study desk (2x2): warm oak desk matching pixel-agents proportions; flat notebook in front of seat, laptop back + lamp right. */
function studyDesk(dark: boolean): ItemSprite {
    const line = "#2b1d14";
    const wood = dark ? "#9a6c43" : "#c6925e";
    const woodHi = dark ? "#b58458" : "#dfb07e";
    const woodDark = dark ? "#6e4a2c" : "#8f643c";

    const p = new Painter(32, 32);
    p.box(0, 15, 32, 9, wood, line).rect(1, 16, 30, 1, woodHi);
    desktop(p);
    p.box(1, 22, 30, 5, woodDark, line);
    p.box(2, 26, 4, 6, woodDark, line);
    // compact right drawer cabinet
    p.box(20, 22, 10, 10, wood, line).rect(21, 26, 8, 1, line).rect(24, 24, 2, 1, "#e5c158").rect(24, 28, 2, 1, "#e5c158");
    // flat open notebook in front of seat (x=4..14, never covers the agent!)
    p.box(4, 17, 10, 5, "#f8fafc", "#475569").rect(9, 18, 1, 3, "#94a3b8").rect(5, 19, 3, 1, "#64748b").rect(11, 19, 2, 1, "#64748b");
    // neat little books on far-left corner
    p.rect(1, 19, 3, 2, "#c84b4b").rect(1, 17, 3, 2, "#3b7ec2");
    // sleek silver laptop BACK offset to the right (facing the agent!)
    p.box(16, 12, 9, 7, "#94a3b8", "#334155").rect(17, 18, 7, 2, "#cbd5e1").px(20, 15, "#f8fafc");
    // arched warm desk lamp on far right
    p.rect(26, 19, 4, 2, "#334155").rect(28, 8, 2, 11, "#475569").rect(25, 6, 4, 2, "#475569");
    p.box(23, 7, 6, 4, "#f59e0b", "#78350f").rect(24, 10, 4, 1, "#fef08a");

    const glow = dark ? "rgba(254, 240, 138, 0.28)" : "rgba(250, 204, 21, 0.25)";
    lightDesk(p);
    monitor(p, 16, 12, 9, 7);
    return {
        ...p.done(),
        overlay: (g, x, y, tick, act) => {
            if (act === "empty") return;
            const pulse = act === "working" && tick % 4 === 0 ? 1 : 0;
            g.fillStyle = "#fef9c3";
            g.fillRect(x + 24, y + 10, 4, 1);
            g.fillStyle = glow;
            g.fillRect(x + 22 - pulse, y + 11, 8 + pulse * 2, 3);
            g.fillRect(x + 20, y + 14, 10, 5);
        },
    };
}

/** Research desk (3x2): wide scholar desk; flat open book in front of seat (x=24), books + laptop back left, globe + lamp right. */
function researchDesk(dark: boolean): ItemSprite {
    const line = "#2b1d14";
    const wood = dark ? "#855a37" : "#ad794c";
    const woodHi = dark ? "#a0714a" : "#c79465";
    const woodDark = dark ? "#5e3e24" : "#7c5534";

    const p = new Painter(48, 32);
    p.box(0, 15, 48, 9, wood, line).rect(1, 16, 46, 1, woodHi);
    desktop(p);
    p.box(1, 22, 46, 5, woodDark, line);
    p.box(2, 23, 11, 9, wood, line).rect(3, 27, 9, 1, line).rect(6, 25, 3, 1, "#d4a64a").rect(6, 29, 3, 1, "#d4a64a");
    p.box(35, 23, 11, 9, wood, line).rect(36, 27, 9, 1, line).rect(39, 25, 3, 1, "#d4a64a").rect(39, 29, 3, 1, "#d4a64a");
    // left wing: reference book stack + laptop BACK facing the agent
    p.rect(2, 16, 6, 3, "#a83e3e").rect(2, 13, 5, 3, "#365f91").rect(3, 10, 4, 3, "#498055").rect(2, 19, 6, 1, line);
    p.box(8, 12, 9, 7, "#94a3b8", "#334155").rect(9, 18, 7, 2, "#cbd5e1").px(12, 15, "#f8fafc");
    // center: flat open journal + sticky notes (chibi 100% unobstructed!)
    p.box(19, 17, 10, 5, "#f8fafc", "#475569").rect(24, 18, 1, 3, "#94a3b8").rect(20, 19, 3, 1, "#475569").rect(26, 19, 2, 1, "#475569");
    p.rect(30, 19, 3, 2, "#fde047").rect(16, 20, 2, 2, "#fda4af");
    // right wing: mini blue-green globe + reading lamp
    p.rect(35, 19, 6, 2, "#926c27").rect(37, 17, 2, 2, "#d4a64a");
    p.box(34, 9, 8, 8, "#3898d4", line).rect(35, 10, 3, 2, "#4ade80").rect(38, 12, 3, 3, "#22c55e").rect(35, 14, 2, 2, "#16a34a").px(36, 10, "#bae6fd");
    p.rect(33, 10, 1, 6, "#e5c158").rect(34, 16, 4, 1, "#e5c158");
    p.rect(42, 19, 4, 2, "#334155").rect(44, 8, 2, 11, "#926c27").rect(41, 6, 4, 2, "#d4a64a");
    p.box(39, 7, 6, 4, "#facc15", "#78350f");

    const glow = dark ? "rgba(254, 240, 138, 0.25)" : "rgba(250, 204, 21, 0.24)";
    lightDesk(p);
    monitor(p, 8, 12, 9, 7);
    return {
        ...p.done(),
        overlay: (g, x, y, tick, act) => {
            if (act === "empty") return;
            g.fillStyle = glow;
            g.fillRect(x + 38, y + 11, 8, 5);
            if (act === "working") {
                g.fillStyle = "#ffffff";
                g.fillRect(x + 35 + (tick % 3), y + 11, 1, 1);
                g.fillStyle = tick % 2 === 0 ? "#7dd3fc" : "#cbd5e1";
                g.fillRect(x + 11, y + 14, 3, 1);
            }
        },
    };
}

/** Comms desk (2x2): sleek reception front w/ chat badge, desk phone left, monitor BACK w/ ON-AIR tally bar + headset stand right. */
function commsDesk(dark: boolean): ItemSprite {
    const line = "#1b1f2b";
    const body = dark ? "#4a5568" : "#cbd5e1";
    const bodyHi = dark ? "#64748b" : "#e2e8f0";
    const bodyDark = dark ? "#334155" : "#94a3b8";
    const accent = dark ? "#0284c7" : "#38bdf8";

    const p = new Painter(32, 32);
    p.box(0, 15, 32, 9, bodyHi, line).rect(1, 16, 30, 2, accent);
    desktop(p, true);
    p.box(1, 22, 30, 8, body, line).rect(2, 23, 28, 1, bodyDark);
    // outward chat/mail badge on reception front
    p.box(12, 24, 8, 5, "#f8fafc", line).rect(14, 26, 4, 1, accent).px(15, 29, line);
    p.rect(2, 30, 4, 2, bodyDark).rect(26, 30, 4, 2, bodyDark);
    // desk phone / bell on far left
    p.box(1, 17, 4, 4, "#334155", line).rect(2, 16, 2, 1, "#facc15");
    // flat keyboard in front of seat
    p.box(6, 18, 9, 3, "#334155", line).rect(7, 19, 7, 1, "#cbd5e1");
    // slim monitor BACK facing the agent, with outward ON-AIR / status tally bar on top
    p.box(17, 9, 9, 9, "#475569", line).rect(19, 12, 5, 3, "#64748b").rect(20, 18, 3, 2, line);
    p.rect(19, 8, 5, 2, line).rect(20, 8, 3, 1, "#38bdf8");
    // headset on tall stand (far right)
    p.rect(28, 10, 1, 10, "#475569").rect(26, 19, 5, 1, line);
    p.rect(26, 8, 5, 2, "#1e293b").rect(25, 10, 2, 4, "#f43f5e").rect(30, 10, 2, 4, "#f43f5e");

    lightDesk(p);
    monitor(p, 17, 9, 9, 9);
    return {
        ...p.done(),
        overlay: (g, x, y, tick, act) => {
            if (act === "empty") return;
            const blink = act === "working" ? tick % 2 === 0 : tick % 6 === 0;
            g.fillStyle = blink ? "#4ade80" : "#facc15";
            g.fillRect(x + 2, y + 18, 1, 1);
            g.fillStyle = blink ? "#f43f5e" : "#4ade80";
            g.fillRect(x + 20, y + 8, 3, 1);
        },
    };
}

/** Data analyst desk (3x2): wide monitor BACK left + tall portrait monitor BACK right + flat chart printout in front of seat + binders. */
function analystDesk(dark: boolean): ItemSprite {
    const line = "#1b1f2b";
    const desk = dark ? "#475569" : "#d8dee9";
    const deskHi = dark ? "#64748b" : "#eceff4";
    const deskDark = dark ? "#334155" : "#94a3b8";

    const p = new Painter(48, 34);
    p.box(0, 17, 48, 9, desk, line).rect(1, 18, 46, 1, deskHi);
    desktop(p);
    p.box(1, 24, 46, 5, deskDark, line).rect(4, 26, 40, 1, deskHi);
    p.box(2, 29, 4, 5, "#334155", line).box(42, 29, 4, 5, "#334155", line);
    // left wing: wide monitor BACK facing the agent, VESA mount + subtle vents
    p.box(1, 8, 15, 11, "#334155", line).rect(2, 9, 13, 2, "#475569");
    p.rect(6, 12, 5, 4, "#1e293b").rect(7, 13, 3, 2, "#64748b");
    p.rect(7, 19, 3, 2, line).rect(5, 21, 7, 1, line);
    // center: flat keyboard + printed colorful chart sheet lying flat on tabletop (visible from above!)
    p.box(18, 20, 10, 3, "#1e293b", line).rect(19, 21, 8, 1, "#cbd5e1");
    p.box(29, 19, 5, 5, "#f8fafc", "#475569").px(30, 22, "#f472b6").px(31, 21, "#38bdf8").px(31, 22, "#38bdf8").px(32, 20, "#4ade80").px(32, 21, "#4ade80").px(32, 22, "#4ade80");
    // right wing: tall VERTICAL (portrait) monitor BACK on VESA arm + color-coded standing binders
    p.box(34, 3, 8, 16, "#334155", line).rect(35, 4, 6, 2, "#475569");
    p.rect(36, 9, 4, 5, "#1e293b").rect(37, 10, 2, 3, "#64748b");
    p.rect(37, 19, 2, 2, line).rect(35, 21, 6, 1, line);
    p.rect(43, 13, 2, 8, "#3b82f6").rect(45, 14, 2, 7, "#f59e0b").rect(43, 12, 4, 1, line);

    const glowA = dark ? "rgba(56, 189, 248, 0.32)" : "rgba(56, 189, 248, 0.25)";
    const glowB = dark ? "rgba(74, 222, 128, 0.32)" : "rgba(74, 222, 128, 0.25)";
    lightDesk(p);
    monitor(p, 1, 8, 15, 11);
    monitor(p, 34, 3, 8, 16);
    return {
        ...p.done(),
        overlay: (g, x, y, tick, act) => {
            if (act === "empty") return;
            g.fillStyle = act === "working" && tick % 2 === 0 ? glowB : glowA;
            g.fillRect(x + 2, y + 7, 13, 1);
            g.fillRect(x + 35, y + 2, 6, 1);
            g.fillStyle = act === "working" && tick % 2 === 0 ? "#4ade80" : "#38bdf8";
            g.fillRect(x + 8, y + 19, 1, 1);
            g.fillRect(x + 37, y + 19, 1, 1);
        },
    };
}

/** Security desk (3x2): dark steel console w/ shield emblem, stacked boxy CCTV monitor BACKS (vents + red beacons), joystick & walkie-talkie. */
function securityDesk(dark: boolean): ItemSprite {
    const line = "#0f141e";
    const steel = dark ? "#2b3342" : "#4a5568";
    const steelHi = dark ? "#3f4a5e" : "#64748b";
    const steelDark = dark ? "#1c222e" : "#334155";
    const recRed = "#ef4444";

    const p = new Painter(48, 36);
    p.box(0, 19, 48, 9, steelHi, line).rect(1, 20, 46, 1, "#94a3b8");
    desktop(p, true);
    p.box(1, 26, 46, 8, steel, line);
    for (let x = 4; x <= 12; x += 2) p.rect(x, 28, 1, 4, steelDark);
    for (let x = 35; x <= 43; x += 2) p.rect(x, 28, 1, 4, steelDark);
    p.box(21, 27, 6, 6, "#38bdf8", line).rect(23, 29, 2, 2, "#facc15");
    p.rect(2, 34, 6, 2, line).rect(40, 34, 6, 2, line);
    // flat control deck in front of seat
    p.box(18, 22, 12, 4, line, line).rect(19, 23, 2, 2, "#38bdf8").rect(22, 23, 2, 2, "#4ade80").rect(25, 23, 2, 2, "#f59e0b").rect(28, 22, 1, 3, "#e2e8f0");
    // helper: boxy industrial CCTV monitor BACK with cooling vents
    const drawCctvBack = (bx: number, by: number, bw: number, bh: number) => {
        p.box(bx, by, bw, bh, steelDark, line);
        p.rect(bx + 2, by + 2, bw - 4, 1, line).rect(bx + 2, by + 4, bw - 4, 1, line);
        p.px(bx + bw - 3, by + bh - 2, "#facc15");
        monitor(p, bx, by, bw, bh);
    };
    // left 2x2 stacked CCTV monitor BACKS + top red alert beacon
    drawCctvBack(1, 5, 8, 7);
    drawCctvBack(9, 5, 8, 7);
    drawCctvBack(1, 12, 8, 8);
    drawCctvBack(9, 12, 8, 8);
    p.rect(2, 19, 14, 1, "#facc15");
    p.box(7, 2, 4, 3, recRed, line);
    // right stacked dual CCTV monitor BACKS + beacon + walkie-talkie
    drawCctvBack(32, 5, 11, 7);
    drawCctvBack(32, 12, 11, 8);
    p.rect(33, 19, 9, 1, "#facc15");
    p.box(36, 2, 4, 3, recRed, line);
    p.rect(45, 9, 1, 6, line).box(43, 14, 4, 7, "#1e293b", line).rect(44, 15, 2, 2, "#38bdf8").px(44, 18, "#4ade80");

    lightDesk(p);
    return {
        ...p.done(),
        overlay: (g, x, y, tick, act) => {
            if (act === "empty") return;
            const recOn = act === "working" ? tick % 2 === 0 : tick % 4 < 2;
            g.fillStyle = recOn ? "#fca5a5" : "#7f1d1d";
            g.fillRect(x + 8, y + 3, 2, 1);
            g.fillRect(x + 37, y + 3, 2, 1);
            if (act === "working") {
                g.fillStyle = "rgba(125, 211, 252, 0.32)";
                g.fillRect(x + 2, y + 4, 14, 1);
                g.fillRect(x + 33, y + 4, 9, 1);
                g.fillStyle = tick % 2 === 0 ? "#4ade80" : "#facc15";
                g.fillRect(x + 19 + (tick % 3) * 3, y + 23, 2, 1);
            }
        },
    };
}

/** Trading desk (3x2): stacked quad-monitor BACKS on VESA spider-arm poles, RGB bias glow, outward LED stock ticker strip. */
function tradingDesk(dark: boolean): ItemSprite {
    const line = "#0d1018";
    const frame = dark ? "#222938" : "#384152";
    const frameHi = dark ? "#343e54" : "#525e75";
    const chartBg = "#0b0f19";
    const up = "#22c55e";
    const down = "#ef4444";

    const p = new Painter(48, 38);
    p.box(0, 21, 48, 9, frameHi, line).rect(1, 22, 46, 1, "#94a3b8");
    desktop(p, true);
    p.box(1, 28, 46, 6, frame, line);
    // outward LED stock ticker strip across front apron
    p.rect(4, 30, 40, 3, chartBg);
    for (let x = 6; x < 42; x += 4) p.rect(x, 31, 2, 1, x % 8 === 6 ? up : down);
    p.box(2, 33, 4, 5, frameHi, line).box(42, 33, 4, 5, frameHi, line);
    // center: flat keyboard + espresso cup
    p.box(18, 24, 11, 3, "#1e293b", line).rect(19, 25, 9, 1, "#cbd5e1").box(30, 24, 3, 3, "#f8fafc", line);
    const drawRig = (rx: number) => {
        p.rect(rx + 6, 4, 3, 19, line).rect(rx + 4, 22, 7, 1, line);
        p.box(rx, 3, 15, 8, frame, line).rect(rx + 1, 4, 13, 1, frameHi).rect(rx + 5, 6, 5, 3, frameHi);
        p.box(rx, 12, 15, 8, frame, line).rect(rx + 1, 13, 13, 1, frameHi).rect(rx + 5, 15, 5, 3, frameHi);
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
            g.fillStyle = chartBg;
            g.fillRect(x + 4, y + 30, 40, 3);
            for (let i = 0; i < 10; i++) {
                const tx = 5 + ((i * 4 + shift) % 38);
                g.fillStyle = (i + shift) % 3 === 0 ? down : up;
                g.fillRect(x + tx, y + 31, 2, 1);
            }
            if (act === "working") {
                g.fillStyle = shift % 2 === 0 ? "rgba(34, 197, 94, 0.34)" : "rgba(239, 68, 68, 0.32)";
                g.fillRect(x + 2, y + 2, 13, 1);
                g.fillRect(x + 33, y + 2, 13, 1);
                g.fillStyle = shift % 2 === 0 ? up : down;
                g.fillRect(x + 8, y + 7, 1, 1);
                g.fillRect(x + 39, y + 16, 1, 1);
            }
        },
    };
}

/** Video editing desk (4x2): big full-tower PC, dual wide editing monitor BACKS, twin studio speakers, jog wheel & shortcut keyboard, tripod camera, clapperboard. */
function videoDesk(dark: boolean): ItemSprite {
    const line = "#0f141e";
    const deskTop = dark ? "#3f495c" : "#64748b";
    const deskHi = dark ? "#55627a" : "#94a3b8";
    const chassis = dark ? "#1f2633" : "#2d3748";
    const chassisHi = dark ? "#333f54" : "#4a5568";
    const recRed = "#ef4444";

    const p = new Painter(64, 36);
    p.box(0, 19, 64, 9, deskTop, line).rect(1, 20, 62, 1, deskHi);
    desktop(p);
    p.box(1, 26, 62, 7, chassis, line).rect(2, 27, 60, 1, chassisHi);
    // front console VU audio bar bay
    p.rect(24, 28, 16, 4, line);
    p.rect(25, 29, 4, 1, "#22c55e").rect(30, 29, 3, 1, "#facc15").rect(25, 31, 6, 1, "#22c55e").rect(32, 31, 2, 1, "#facc15");
    p.box(2, 32, 5, 4, chassisHi, line).box(57, 32, 5, 4, chassisHi, line);

    // left wing: big full-tower workstation PC (x=1..9, y=4..23)
    p.box(1, 4, 8, 19, chassis, line).rect(2, 5, 6, 1, chassisHi);
    p.rect(2, 7, 1, 14, "#38bdf8").rect(4, 7, 4, 4, line).rect(4, 12, 4, 4, line).rect(4, 17, 4, 4, line);
    p.px(5, 8, "#38bdf8").px(6, 9, "#38bdf8").px(5, 13, "#a855f7").px(6, 14, "#a855f7").px(7, 6, "#4ade80");
    // left studio monitor speaker
    p.box(10, 12, 5, 10, chassis, line).rect(11, 13, 3, 3, "#334155").px(12, 14, "#facc15").rect(11, 17, 3, 3, line).px(12, 18, "#94a3b8");
    // left wide editing monitor BACK (facing the agent!)
    p.box(15, 8, 10, 10, "#334155", line).rect(16, 9, 8, 2, "#475569").rect(18, 12, 4, 3, "#1e293b");
    p.rect(19, 18, 2, 3, line).rect(17, 21, 6, 1, line);

    // center (x=25..39): flat color-coded editing keyboard + jog wheel + low boom mic (chibi 100% clear!)
    p.box(25, 22, 10, 3, line, line).rect(26, 23, 2, 1, "#ef4444").rect(28, 23, 2, 1, "#38bdf8").rect(30, 23, 2, 1, "#facc15").rect(32, 23, 2, 1, "#22c55e");
    p.box(36, 21, 4, 4, chassisHi, line).rect(37, 22, 2, 2, "#e2e8f0");
    p.rect(23, 20, 2, 1, line).rect(24, 19, 2, 2, "#1e293b");

    // right wing: right wide reference monitor BACK + matching studio speaker
    p.box(40, 8, 10, 10, "#334155", line).rect(41, 9, 8, 2, "#475569").rect(43, 12, 4, 3, "#1e293b");
    p.rect(44, 18, 2, 3, line).rect(42, 21, 6, 1, line);
    p.box(51, 12, 5, 10, chassis, line).rect(52, 13, 3, 3, "#334155").px(53, 14, "#facc15").rect(52, 17, 3, 3, line).px(53, 18, "#94a3b8");
    // cinema camera on mini tripod with glass lens + red tally light
    p.rect(58, 16, 1, 5, line).rect(60, 16, 1, 5, line).px(57, 20, line).px(61, 20, line);
    p.box(56, 10, 7, 6, "#1e293b", line).rect(58, 11, 3, 4, line).px(59, 12, "#7dd3fc");
    p.rect(58, 8, 3, 2, line).px(59, 8, recRed);
    // black-and-white film clapperboard on right front corner
    p.box(53, 25, 8, 6, line, line).rect(54, 26, 6, 1, "#f8fafc").px(55, 26, line).px(57, 26, line).px(59, 26, line).rect(54, 28, 6, 2, chassisHi);

    lightDesk(p);
    monitor(p, 15, 8, 10, 10);
    monitor(p, 40, 8, 10, 10);
    return {
        ...p.done(),
        overlay: (g, x, y, tick, act) => {
            if (act === "empty") return;
            const recOn = act === "working" ? tick % 2 === 0 : tick % 4 < 2;
            g.fillStyle = recOn ? recRed : "#7f1d1d";
            g.fillRect(x + 59, y + 8, 1, 1);
            const strip = ["#38bdf8", "#a855f7", "#22c55e", "#f472b6"];
            g.fillStyle = act === "working" ? strip[tick % strip.length]! : "#38bdf8";
            g.fillRect(x + 2, y + 7, 1, 14);
            if (act === "working") {
                g.fillStyle = "rgba(125, 211, 252, 0.3)";
                g.fillRect(x + 16, y + 7, 8, 1);
                g.fillRect(x + 41, y + 7, 8, 1);
                g.fillStyle = line;
                g.fillRect(x + 24, y + 28, 16, 4);
                const l1 = 4 + ((tick * 3) % 8);
                const l2 = 5 + ((tick * 2 + 3) % 8);
                g.fillStyle = "#22c55e";
                g.fillRect(x + 25, y + 29, Math.min(l1, 7), 1);
                g.fillRect(x + 25, y + 31, Math.min(l2, 7), 1);
                if (l1 > 7) {
                    g.fillStyle = "#facc15";
                    g.fillRect(x + 32, y + 29, Math.min(l1 - 7, 4), 1);
                }
                if (l2 > 7) {
                    g.fillStyle = l2 > 10 ? recRed : "#facc15";
                    g.fillRect(x + 32, y + 31, Math.min(l2 - 7, 5), 1);
                }
            }
        },
    };
}

/** Executive desk (4x2): grand mahogany boss desk; flat blotter in front of seat (x=32), banker's lamp + trays left, laptop back + trophy + bonsai right. */
function executiveDesk(dark: boolean): ItemSprite {
    const line = "#1b1410";
    const wood = dark ? "#5e3322" : "#7c452d";
    const woodHi = dark ? "#7a442e" : "#9c593b";
    const woodDark = dark ? "#3f2014" : "#542d1c";
    const gold = "#f5c542";
    const goldDark = "#a87918";

    const p = new Painter(64, 34);
    p.box(0, 17, 64, 9, wood, line).rect(1, 18, 62, 1, woodHi);
    desktop(p);
    p.box(1, 24, 62, 9, woodDark, line);
    p.box(3, 25, 14, 7, wood, line).rect(5, 27, 10, 3, woodDark);
    p.box(19, 25, 26, 7, wood, line).rect(21, 26, 22, 5, woodDark);
    p.box(47, 25, 14, 7, wood, line).rect(49, 27, 10, 3, woodDark);
    // outward gold nameplate centered on front
    p.box(25, 27, 14, 4, gold, goldDark).rect(27, 28, 10, 1, "#fef08a").rect(28, 29, 8, 1, goldDark);
    p.rect(2, 32, 15, 2, line).rect(47, 32, 15, 2, line);
    // left wing: classic green banker's lamp + stacked inbox trays
    p.rect(5, 20, 6, 2, goldDark).rect(7, 12, 2, 8, gold);
    p.box(3, 9, 10, 5, "#16a34a", line).rect(4, 13, 8, 1, "#fef08a");
    p.box(14, 18, 7, 4, woodHi, line).rect(15, 17, 5, 2, "#f8fafc");
    p.box(14, 14, 7, 4, woodHi, line).rect(15, 13, 5, 2, "#f8fafc");
    // center: flat green leather blotter + flat folio + pen holder (chibi 100% unobstructed!)
    p.rect(24, 19, 16, 4, "#14532d").rect(25, 20, 14, 2, "#166534").rect(28, 20, 8, 2, "#f8fafc");
    p.rect(41, 18, 2, 3, goldDark).px(41, 17, "#ef4444").px(42, 17, "#38bdf8");
    // right wing: silver laptop BACK (offset right!) + golden trophy + mini bonsai
    p.box(43, 13, 9, 7, "#cbd5e1", "#334155").rect(44, 19, 7, 2, "#94a3b8").px(47, 16, "#f8fafc");
    p.rect(52, 19, 5, 2, goldDark).rect(54, 16, 1, 3, gold);
    p.box(52, 11, 6, 5, gold, goldDark).rect(53, 12, 2, 2, "#fef9c3").px(51, 13, gold).px(58, 13, gold);
    p.box(58, 16, 5, 5, "#b45309", line).rect(59, 13, 3, 3, "#22c55e").px(60, 12, "#15803d");

    const glow = dark ? "rgba(254, 240, 138, 0.28)" : "rgba(250, 204, 21, 0.26)";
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
                g.fillStyle = "#ffffff";
                g.fillRect(x + gx, y + 28, 2, 1);
                if (tick % 4 === 0) g.fillRect(x + 53, y + 12, 2, 1);
            }
        },
    };
}
/** A plain wooden door (pixel-agents ships none). */
function door(dark: boolean): Sprite {
    const wood = dark ? "#6b4a2f" : "#9c6b43";
    const shade = dark ? "#523822" : "#7d5434";
    const line = "#2a1c12";
    const p = new Painter(16, 32);
    p.rect(0, 2, 16, 30, line).rect(1, 3, 14, 29, wood);
    p.rect(3, 5, 10, 10, shade).rect(4, 6, 8, 8, wood).rect(3, 18, 10, 11, shade).rect(4, 19, 8, 9, wood);
    p.rect(12, 17, 2, 2, "#e0b84a");
    bevel(p, 1, 4, 14, 27);
    p.rect(2, 5, 12, 1, "#30143340").rect(1, 30, 14, 2, "#26173770");
    p.rect(11, 19, 3, 1, "#42213288").px(12, 17, "#fff5ab");
    return p.done();
}

/** A wooden-framed window with clear glass: the real sky behind the page shows through it. */
function windowArt(dark: boolean): ItemSprite {
    const wood = dark ? "#6b4a2f" : "#9c6b43";
    const hi = dark ? "#80593a" : "#b98457";
    const line = "#2a1c12";
    const p = new Painter(32, 32);
    const pane = { x: 5, y: 5, w: 22, h: 17 };
    p.rect(3, 3, 26, 21, line).rect(4, 4, 24, 19, wood).rect(4, 4, 24, 1, hi);
    p.g.clearRect(pane.x, pane.y, pane.w, pane.h);
    glaze(p, pane, PIXEL_GLASS);
    p.rect(15, 5, 2, 17, wood).rect(5, 13, 22, 1, wood);
    // sill
    p.rect(1, 23, 30, 4, line).rect(2, 23, 28, 2, hi).rect(2, 25, 28, 1, wood);
    p.rect(pane.x, pane.y, pane.w, 2, "#3c32652b").rect(17, pane.y, 1, pane.h, "#3c326544");
    p.rect(2, 24, 27, 1, "#fffde6b0").rect(3, 27, 28, 2, "#31193538");
    return { ...p.done(), holes: [pane] };
}

/** A 2x2 brushed-steel office elevator with sliding doors and a warm-lit interior cab. */
function elevator(dark: boolean): ItemSprite {
    const line = "#1b1f2b";
    const steel = dark ? "#5b6578" : "#8994a8";
    const steelHi = dark ? "#768299" : "#aab5c8";
    const steelDark = dark ? "#3b4252" : "#5e687c";
    const doorFill = dark ? "#7b869b" : "#b5bfd0";
    const doorHi = dark ? "#95a0b5" : "#cfd7e5";
    const doorShade = dark ? "#545e70" : "#8893a6";
    const cabWall = dark ? "#4a3e33" : "#6c5b4b";
    const cabWallHi = dark ? "#5d4e40" : "#85715d";
    const cabFloor = dark ? "#2a2420" : "#3f3730";
    const rail = dark ? "#95a0b5" : "#d5dce8";
    const lamp = "#ffe8a3";
    const indicator = "#4ade80";

    const cab = new Painter(32, 32);
    cab.rect(6, 10, 20, 22, cabWall);
    cab.rect(8, 12, 16, 17, cabWallHi);
    // ceiling glow + handrail + floor sill
    cab.rect(9, 10, 14, 2, lamp);
    cab.rect(7, 21, 18, 2, steelDark).rect(7, 21, 18, 1, rail);
    cab.rect(6, 29, 20, 3, cabFloor).rect(6, 31, 20, 1, line);
    const cabSp = cab.done();

    const makeDoor = (left: boolean): Sprite => {
        const d = new Painter(10, 22);
        d.rect(0, 0, 10, 22, doorFill);
        d.rect(left ? 1 : 2, 1, 2, 20, doorHi);
        d.rect(left ? 8 : 1, 1, 1, 20, doorShade);
        d.rect(left ? 9 : 0, 0, 1, 22, line);
        d.rect(0, 0, 10, 1, steelDark).rect(0, 21, 10, 1, line);
        d.rect(0, 1, 10, 2, "#20183342").rect(0, 19, 10, 2, "#20183330");
        for (let i = 0; i < 4; i++) d.rect(6 - i * 2, 5 + i, 4, 1, "#ffffff55");
        return d.done();
    };
    const doorL = makeDoor(true);
    const doorR = makeDoor(false);

    const frame = new Painter(32, 32);
    // top transom + side jambs (leaving doorway 6..25, 10..31 transparent)
    frame.rect(2, 3, 28, 7, line).rect(3, 4, 26, 5, steel).rect(3, 4, 26, 1, steelHi);
    frame.rect(2, 10, 4, 22, line).rect(3, 10, 2, 22, steel).rect(5, 10, 1, 22, steelDark);
    frame.rect(26, 10, 4, 22, line).rect(27, 10, 2, 22, steel).rect(26, 10, 1, 22, steelDark);
    // top floor indicator panel
    frame.rect(11, 5, 10, 3, line).rect(12, 6, 8, 1, "#2a3040").rect(15, 6, 2, 1, "#f59e0b");
    // call buttons on right jamb
    frame.rect(27, 18, 2, 5, line).px(27, 19, lamp).px(27, 21, steelHi);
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
        elevator: { cab: cabSp, doorL, doorR, frame: frameSp, openX: 6, openY: 10, openW: 20, openH: 22, slide: 9, indicator },
    };
}

/** The whole office's art, for light or dark mode. */
export async function loadPixelAgentsKit(scheme: Scheme): Promise<StyleKit> {
    const names = ["floor_6", "wall_0", "DESK_FRONT", "PC_BACK", "COFFEE_TABLE", "PLANT", "LARGE_PLANT", "DOUBLE_BOOKSHELF", "LARGE_PAINTING", "CLOCK", "WHITEBOARD", "BIN"] as const;
    const imgs = Object.fromEntries(await Promise.all(names.map(async (n) => [n, await loadImage(`${BASE}${n}.png`)] as const))) as Record<(typeof names)[number], HTMLImageElement>;
    const col = COLORS[scheme];

    const floors = {
        2: colorized(imgs.floor_6, 0, 0, 16, 16, col.work),
        3: carpet(scheme === "dark"),
    } as Record<number, Sprite>;
    const slate = PIXEL_TILES[scheme];
    const kitchenFloor = [kitchenTile(slate, true), kitchenTile(slate, false)] as const;
    const walls = Array.from({ length: 16 }, (_, i) => colorized(imgs.wall_0, (i % 4) * 16, Math.floor(i / 4) * 32, 16, 32, col.wall));
    // on the outer edge (nothing below) only the wall's top shows
    const tops = walls.map((w) => new Painter(16, 16).image(w.img, 0, 0).done());
    const glass = walls.map((w, mask) => glassWall(w, mask, { top: GLASS_TOP, bottom: 31, frame: "#2a1c12", look: PIXEL_GLASS }));
    const glassTops = tops.map((w, mask) => glassTop(w, mask, 2, PIXEL_GLASS));

    const dark = scheme === "dark";
    const desk = makeDesk(imgs.DESK_FRONT, imgs.PC_BACK);
    const counters = counterArt(KITCHEN_PIXEL);
    const art: Record<Item["kind"], ItemSprite> = {
        desk,
        itDesk: itDesk(dark),
        studyDesk: studyDesk(dark),
        researchDesk: researchDesk(dark),
        commsDesk: commsDesk(dark),
        analystDesk: analystDesk(dark),
        securityDesk: securityDesk(dark),
        tradingDesk: tradingDesk(dark),
        videoDesk: videoDesk(dark),
        executiveDesk: executiveDesk(dark),
        ceo_desk: ceoDeskArt(CEO_PIXEL, scheme === "dark"),
        sofa: couchArt(0, COUCH_BLUE),
        table: table(imgs.COFFEE_TABLE),
        plant: asSprite(imgs.PLANT, 2, 32, 14),
        tallPlant: asSprite(imgs.LARGE_PLANT, 6, 48, 23),
        shelf: shelf(imgs.DOUBLE_BOOKSHELF),
        painting: asSprite(imgs.LARGE_PAINTING, 3, 28, 29),
        clock: asSprite(imgs.CLOCK, 3, 23, 13),
        window: windowArt(dark),
        door: door(dark),
        elevator: elevator(dark),
        board: asSprite(imgs.WHITEBOARD, 3, 26, 29),
        bin: asSprite(imgs.BIN, 3, 16, 13),
        cushion: cushionArt(GEAR_PIXEL, 0),
        printer: printerArt(GEAR_PIXEL),
        aquarium: aquariumArt(GEAR_PIXEL),
        rack: rackArt(GEAR_PIXEL),
        ...leisureArt(LEISURE_PIXEL),
        ...kitchenArt(KITCHEN_PIXEL),
        counter: counters.white,
        ...lampArt(LEISURE_PIXEL.line),
        partition: partitionArt(0, PIXEL_GLASS, { frame: "#2a1c12", hi: PIXEL_GLASS.glint }),
    };
    const cushions = [0, 1].map((n) => cushionArt(GEAR_PIXEL, n));
    const couches = [0, 1, 2, 3].map((r) => couchArt(r, COUCH_BLUE));
    const partitions = [art.partition, partitionArt(1, PIXEL_GLASS, { frame: "#2a1c12", hi: PIXEL_GLASS.glint })];
    const desks = new Map<string, ItemSprite>();
    const chairs = new Map<ChairKind, Sprite>();
    return {
        wallCap: GLASS_TOP,
        floor: (kind, col, row) => (kind === FLOOR_KITCHEN ? kitchenFloor[(col + row) % 2 === 0 ? 0 : 1] : (floors[kind] ?? floors[2]!)),
        wall: (mask, floorBelow) => (floorBelow || mask & 4 ? walls[mask]! : tops[mask]!),
        glassWall: (mask, floorBelow) => (floorBelow ? glass[mask]! : glassTops[mask]!),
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
            if (!desks.has(key)) desks.set(key, { ...base, back: chairSprite(ch, DESK_SEAT[it.kind].x, base.w, base.h, dark) });
            return desks.get(key)!;
        },
        chair(kind) {
            if (!chairs.has(kind)) chairs.set(kind, new Painter(24, 24).image(chairSprite(kind, 12, 24, 34, dark).img, 0, 0).done());
            return chairs.get(kind)!;
        },
    };
}

const FONT = 'ui-monospace, "SF Mono", Menlo, Consolas, monospace';

export const PIXEL_AGENTS_TOKENS: Record<Scheme, StyleTokens> = {
    light: { backdrop: "#c9ced8", font: FONT, ink: "#1e2230", bubble: "#ffffff", bubbleEdge: "#2c3242", alert: "#ffe066", alertInk: "#1e2230", bubbleShape: "square", textCase: "uppercase", label: "#2c3242", labelInk: "#ffffff" },
    dark: { backdrop: "#14161c", font: FONT, ink: "#1e2230", bubble: "#ffdce8", bubbleEdge: "#0c0d12", alert: "#ffe580", alertInk: "#1e2230", bubbleShape: "square", textCase: "uppercase", label: "#3a4152", labelInk: "#e6e8ef" },
};
