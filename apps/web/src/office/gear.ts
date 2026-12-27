// Office gear that both styles share, drawn from a small ink set: a floor cushion, a printer, an aquarium and a server
// rack. The printer, the aquarium and the rack are alive (paper, fish, blinking lights) through `overlay`.

import { Painter, type Sprite } from "./paint";
import type { DeskActivity, ItemSprite } from "./styles/types";

export type GearInk = {
    line: string;
    metal: string;
    metalLit: string;
    metalDark: string;
    screen: string;
    glass: string;
    water: string;
    waterDeep: string;
    sand: string;
    plant: string;
    wood: string;
    woodDark: string;
    fish: string;
    fish2: string;
    paper: string;
    led: string;
    ledWarn: string;
    cushions: readonly [string, string];
    cushionLit: readonly [string, string];
};

export const GEAR_PIXEL: GearInk = {
    line: "#2a1c12",
    metal: "#b9bccb",
    metalLit: "#dcdee8",
    metalDark: "#8a8da0",
    screen: "#3a4a6a",
    glass: "#bfe6f2",
    water: "#4aa3d6",
    waterDeep: "#2f7db0",
    sand: "#e0c27a",
    plant: "#3f9a55",
    wood: "#8a5a34",
    woodDark: "#5e3a1e",
    fish: "#f08a24",
    fish2: "#f2d24a",
    paper: "#ffffff",
    led: "#58e07a",
    ledWarn: "#f2a63a",
    cushions: ["#c46f8e", "#6fa8c4"],
    cushionLit: ["#dc8fab", "#8cc2dc"],
};

export const GEAR_PASTEL: GearInk = {
    line: "#8a6a8a",
    metal: "#f1eaf7",
    metalLit: "#ffffff",
    metalDark: "#cbbfdc",
    screen: "#b9d6f5",
    glass: "#e6f6fb",
    water: "#9fd8ee",
    waterDeep: "#7cc0e0",
    sand: "#fbe7b5",
    plant: "#8fd6a0",
    wood: "#f3c9a0",
    woodDark: "#d9a577",
    fish: "#ffb07a",
    fish2: "#ffe28a",
    paper: "#ffffff",
    led: "#7fe0a0",
    ledWarn: "#ffc46e",
    cushions: ["#ff9ec7", "#a9c8ff"],
    cushionLit: ["#ffc4df", "#cfe0ff"],
};

const SHADE = "rgba(28, 17, 47, 0.23)";
const SHINE = "rgba(255, 255, 255, 0.55)";

function ground(p: Painter) {
    p.rect(2, p.h - 3, p.w - 2, 2, "rgba(20, 16, 30, 0.12)")
        .rect(4, p.h - 1, p.w - 6, 1, "rgba(20, 16, 30, 0.08)")
        .rect(3, p.h - 3, p.w - 5, 1, SHADE);
}

/** A round floor cushion (pouf); `n` picks one of two colors. 16x16. */
export function cushionArt(ink: GearInk, n: number): Sprite {
    const i = Math.abs(n) % 2;
    const p = new Painter(16, 16);
    ground(p);
    p.map(0, 1, [
        ".....######.....",
        "...##hhhhll##...",
        "..#hhllllllll#..",
        ".#hllllccclllc#.",
        ".#llllc##hlllc#.",
        "#llllllhhllllcc#",
        "#cllllllllllccc#",
        "#ccllllllllcccc#",
        "#ccchhhhhcccccc#",
        ".#cccccccccccc#.",
        ".#cccccccccccc#.",
        "..#cccccccccc#..",
        "...##cccccc##...",
        ".....######.....",
    ], { "#": ink.line, h: ink.paper, l: ink.cushionLit[i]!, c: ink.cushions[i]! });
    p.rect(5, 13, 6, 1, SHADE).rect(4, 11, 8, 2, SHADE).rect(12, 8, 2, 3, SHADE);
    return p.done();
}

/** A floor-standing printer, 16x24 over one tile. Prints while its activity is "working". */
export function printerArt(ink: GearInk): ItemSprite {
    const p = new Painter(16, 24);
    ground(p);
    // Recessed plinth, lower paper cassette and output throat.
    p.rect(2, 20, 12, 3, ink.line).rect(4, 22, 8, 1, ink.metalDark);
    p.box(1, 9, 14, 13, ink.metal, ink.line).rect(12, 10, 2, 11, ink.metalDark);
    p.rect(2, 14, 10, 3, ink.metalDark).rect(3, 15, 8, 2, ink.line);
    p.rect(2, 18, 10, 1, ink.metalLit).rect(5, 18, 4, 1, ink.metalDark);
    // Scanner lid and a small tilted display on a stepped hinge.
    p.box(0, 6, 16, 8, ink.metalDark, ink.line).rect(1, 7, 14, 4, ink.metalLit);
    p.rect(3, 8, 10, 2, ink.metal).rect(1, 11, 12, 1, ink.paper);
    p.rect(9, 5, 2, 3, ink.line).rect(8, 8, 5, 1, ink.metalDark);
    p.box(6, 1, 8, 5, ink.screen, ink.line).rect(7, 2, 4, 1, ink.glass).px(12, 4, ink.led);
    for (let x = 3; x <= 7; x += 2) p.px(x, 12, ink.line);
    return {
        ...p.done(),
        live: true,
        overlay: (g, x, y, tick, act: DeskActivity) => {
            const printing = act === "working";
            g.fillStyle = printing && tick % 2 ? ink.led : printing ? ink.ledWarn : ink.led;
            g.fillRect(x + 11, y + 12, 2, 1);
            if (!printing) return;
            const h = 2 + (tick % 5);
            g.fillStyle = ink.paper;
            g.fillRect(x + 3, y + 16, 8, h);
            g.fillStyle = ink.metalDark;
            g.fillRect(x + 4, y + 17, 6, 1);
        },
    };
}

/** A fish tank on a wooden stand, 32x28 over two tiles: swimming fish and rising bubbles. */
export function aquariumArt(ink: GearInk): ItemSprite {
    const p = new Painter(32, 28);
    ground(p);
    for (const x of [4, 24]) p.rect(x, 24, 4, 3, ink.line);
    p.box(3, 16, 26, 10, ink.woodDark, ink.line);
    for (const x of [4, 15]) {
        p.rect(x, 19, 10, 5, ink.wood).rect(x, 19, 10, 1, SHINE);
        p.rect(x + (x === 4 ? 8 : 1), 21, 1, 2, ink.line);
    }
    p.rect(26, 18, 2, 7, SHADE);
    p.box(1, 1, 30, 18, ink.glass, ink.line);
    p.rect(2, 2, 28, 3, ink.water).rect(3, 2, 18, 1, ink.glass);
    p.rect(2, 5, 28, 12, ink.waterDeep).rect(3, 6, 24, 8, ink.water);
    p.rect(3, 6, 24, 1, "rgba(255,255,255,0.22)").rect(28, 5, 2, 12, SHADE);
    p.rect(2, 14, 26, 2, ink.sand).rect(2, 16, 26, 1, ink.woodDark);
    p.rect(3, 6, 1, 7, SHINE).rect(6, 7, 2, 1, SHINE).rect(5, 8, 2, 1, SHINE);
    p.rect(7, 9, 1, 5, ink.plant).rect(8, 8, 1, 4, ink.plant).rect(6, 11, 1, 3, ink.plant).rect(23, 10, 1, 4, ink.plant).rect(24, 8, 1, 4, ink.plant);
    p.rect(14, 12, 4, 2, ink.metalDark).rect(15, 11, 2, 1, ink.metalDark);
    p.rect(4, 2, 24, 1, ink.metalLit);
    return {
        ...p.done(),
        live: true,
        overlay: (g, x, y, tick) => {
            // two fish ping-pong across the tank at different speeds, a few bubbles rise
            const swim = (span: number, speed: number, phase: number) => {
                const t = (tick * speed + phase) % (span * 2);
                return t < span ? { at: t, right: true } : { at: span * 2 - t, right: false };
            };
            const a = swim(20, 1, 0);
            const b = swim(16, 1.5, 9);
            for (const [f, row, color, tail] of [
                [a, 7, ink.fish, ink.fish2],
                [b, 11, ink.fish2, ink.fish],
            ] as const) {
                const fx = x + 4 + Math.floor(f.at);
                g.fillStyle = color;
                g.fillRect(fx, y + row, 4, 2);
                g.fillStyle = tail;
                g.fillRect(f.right ? fx - 1 : fx + 4, y + row, 1, 2);
                g.fillStyle = ink.line;
                g.fillRect(f.right ? fx + 3 : fx, y + row, 1, 1);
            }
            g.fillStyle = ink.glass;
            for (const [bx, phase] of [[11, 0], [20, 4]] as const) g.fillRect(x + bx, y + 14 - ((tick + phase) % 10), 1, 1);
        },
    };
}

/** A server rack, 16x32 over one tile: units with blinking lights. */
export function rackArt(ink: GearInk): ItemSprite {
    const p = new Painter(16, 32);
    ground(p);
    p.box(1, 1, 14, 30, ink.metalDark, ink.line);
    p.rect(2, 2, 12, 3, ink.metal).rect(2, 4, 11, 1, ink.metalLit);
    for (let x = 5; x < 12; x += 2) p.rect(x, 2, 1, 2, ink.metalDark);
    p.rect(2, 5, 11, 24, ink.line).rect(13, 5, 1, 25, SHADE);
    for (let u = 0; u < 5; u++) {
        const y = 5 + u * 5;
        p.rect(3, y, 9, 4, ink.metal).rect(3, y, 8, 1, ink.metalLit);
        p.rect(4, y + 1, 4, 2, ink.line).rect(3, y + 3, 9, 1, ink.metalDark);
        for (const x of [9, 11]) p.rect(x, y + 1, 1, 2, ink.screen);
    }
    p.rect(2, 29, 10, 1, ink.screen).rect(4, 29, 5, 1, ink.metal);
    return {
        ...p.done(),
        live: true,
        overlay: (g, x, y, tick) => {
            for (let u = 0; u < 5; u++) {
                const on = ((tick >> (u % 3)) + u * 7) % 5;
                g.fillStyle = on === 0 ? ink.ledWarn : ink.led;
                if (on !== 4) g.fillRect(x + 5, y + 6 + u * 5, 1, 1);
                g.fillStyle = (tick + u * 3) % 4 < 2 ? ink.led : ink.metalDark;
                g.fillRect(x + 7, y + 6 + u * 5, 1, 1);
            }
        },
    };
}
