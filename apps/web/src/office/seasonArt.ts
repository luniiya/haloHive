// Pixel art for the seasons: hats on the agents, decorations in the room, things in the sky.

import type { PixelMap } from "./chibis";
import { isFloorTile, tileAt, TILE, WALL, type Layout } from "./officeModel";
import { standsUp, type Hold } from "./roomPaint";
import { hash2 } from "./outsideModel";
import type { Hat, Season } from "./seasonModel";

const INK: Record<string, string> = {
    K: "#3a2c4f", W: "#ffffff", R: "#ff5f7a", G: "#4fbf7f", g: "#2f8f63", Y: "#ffd56b", O: "#ff9a3c", o: "#e0762a",
    P: "#ff9ec7", V: "#8a63d8", B: "#8fd0ff", T: "#39c5bb", N: "#9a6a44", n: "#7a4f33",
};

/** What the night lays over an agent and its hat. */
export const NIGHT_SHADE = "rgba(28, 14, 62, 0.3)";

function map(g: CanvasRenderingContext2D, rows: PixelMap, x: number, y: number, shaded = false) {
    rows.forEach((row, dy) => {
        for (let dx = 0; dx < row.length; dx++) {
            const ink = INK[row[dx]!];
            if (!ink) continue;
            g.fillStyle = ink;
            g.fillRect(Math.round(x) + dx, Math.round(y) + dy, 1, 1);
            if (!shaded) continue;
            g.fillStyle = NIGHT_SHADE;
            g.fillRect(Math.round(x) + dx, Math.round(y) + dy, 1, 1);
        }
    });
}

/** `sink` = how many of the bottom rows sit down over the head. */
export const HATS: Record<Hat, { rows: PixelMap; sink: number }> = {
    santa: { sink: 2, rows: ["..WW......", ".WWRRR....", "..RRRRRR..", ".RRRRRRRR.", "WWWWWWWWWW", "WWWWWWWWWW"] },
    elf: { sink: 2, rows: ["....Y.....", "....GG....", "...GGGG...", "..GGGGGG..", ".GGGGGGGG.", "RRRRRRRRRR"] },
    antlers: { sink: 1, rows: ["N.N......N.N", "NNN......NNN", ".NN......NN.", "..NN....NN..", "..nnnnnnnn.."] },
    witch: { sink: 2, rows: [".....KK.....", "....KKK.....", "....KVKK....", "...KVKKK....", "...OOOOOO...", "KKKKKKKKKKKK"] },
    pumpkin: { sink: 3, rows: ["....g.....", "..OOgOOO..", ".OOOOOOOO.", "OOYOOOOYOO", "OOOOOOOOOO", ".ooooooo.."] },
    horns: { sink: 1, rows: ["R........R", "RR......RR", ".RR....RR."] },
    party: { sink: 2, rows: ["....Y....", "....P....", "...PBP...", "...BPP...", "..PPPBP..", "..PBPPP..", ".YYYYYYY."] },
    crown: { sink: 2, rows: ["Y...Y...Y", "YY.YYY.YY", "YYYYYYYYY", "YPYYBYYPY", "ooooooooo"] },
    rainbow: { sink: 2, rows: ["...RRRR...", ".OOOOOOOO.", ".YYYYYYYY.", "GGGGGGGGGG", "BBBBBBBBBB", "VVVVVVVVVVVV"] },
    propeller: { sink: 2, rows: ["RRR.BBB", "...K...", "..YRY..", ".YYRBB.", "YYYRBBB"] },
    bow: { sink: 2, rows: ["PP...PP", "PWPRPWP", "PPPRPPP", "PP...PP"] },
    twintails: { sink: 1, rows: [".KK..........KK.", "TTTT........TTTT", "TTT..........TTT", "TT............TT", "TT............TT", "T..............T"] },
    glasses: { sink: 7, rows: ["KKKK..KKKK", "KBBKKKKBBK", "KBBK..KBBK", "KKKK..KKKK"] },
    halo: { sink: -1, rows: ["..YYYYY..", "YY.....YY", "..YYYYY.."] },
    helmet: { sink: 9, rows: ["...BBBBBBBB...", "..BW........B.", ".BW..........B", "B............B", "B............B", "B............B", "B............B", ".B..........B.", "..BBBBBBBBBB.."] },
    catEars: { sink: 2, rows: ["K........K", "KK......KK", "KPK....KPK", "KPPK..KPPK"] },
};

/** Where the top of a chibi's head is: its highest row, and the middle of the head a few rows down. */
export function headTop(frame: PixelMap): { x: number; y: number } {
    const filled = (row: string) => row.search(/[^.]/) >= 0;
    const y = Math.max(0, frame.findIndex(filled));
    const row = frame[Math.min(frame.length - 1, y + 3)] ?? "";
    return { y, x: (row.search(/[^.]/) + row.replace(/\.+$/, "").length) / 2 };
}

/** `(left, top)` = where the chibi's frame is drawn. */
export function drawHat(g: CanvasRenderingContext2D, hat: Hat, frame: PixelMap, left: number, top: number, shaded = false) {
    const { rows, sink } = HATS[hat];
    const head = headTop(frame);
    const width = Math.max(...rows.map((r) => r.length));
    const x = Math.round(left + head.x - width / 2);
    const y = top + head.y - rows.length + sink;
    map(g, rows, x, y, shaded);
    return { left: x, top: y, width, height: rows.length };
}

const GARLANDS: Partial<Record<Season, { wire: string; colors: readonly string[]; shape: "bulb" | "flag" }>> = {
    xmas: { wire: "#2f8f63", colors: ["#ff5f7a", "#ffd56b", "#8fd0ff", "#ff9ec7"], shape: "bulb" },
    newyear: { wire: "#c9a227", colors: ["#ffd56b", "#ffffff", "#ff9ec7"], shape: "bulb" },
    halloween: { wire: "#3a2c4f", colors: ["#ff9a3c", "#8a63d8"], shape: "flag" },
    pride: { wire: "#9a8fb8", colors: ["#ff5f7a", "#ff9a3c", "#ffd56b", "#4fbf7f", "#5aa8ff", "#8a63d8"], shape: "flag" },
};
const WEB: PixelMap = ["WWWWWWWWWW", "WW..W..W..", "W.W.W.W...", "W..WWW....", "WWWW......", "W..W......", "W.W.......", "WW........", "W.........", "W........."];

/** Along every back wall: a string of lights or bunting, and cobwebs in the corners for halloween. */
export function drawGarlands(g: CanvasRenderingContext2D, l: Layout, season: Season, tick: number, hold?: Hold) {
    const garland = GARLANDS[season];
    if (!garland) return;
    // solid walls seen from the front, two tiles or more in a row: not the glass inside, not the end of a divider
    const faces = (c: number, r: number) => tileAt(l, c, r) === WALL && isFloorTile(tileAt(l, c, r + 1));
    const backWall = (c: number, r: number) => faces(c, r) && (faces(c - 1, r) || faces(c + 1, r));
    for (let r = 0; r < l.rows; r++)
        for (let c = 0; c < l.cols; c++) {
            if (!backWall(c, r)) continue;
            const draw = () => {
                const x = c * TILE;
                const y = r * TILE - 4;
                // the wire sags between two nails per tile
                g.fillStyle = garland.wire;
                for (let i = 0; i < TILE; i++) g.fillRect(x + i, y + Math.round(Math.sin((i / TILE) * Math.PI) * 3), 1, 1);
                [3, 11].forEach((i, k) => {
                    const n = c * 2 + k;
                    const hang = y + Math.round(Math.sin((i / TILE) * Math.PI) * 3) + 1;
                    g.fillStyle = garland.colors[n % garland.colors.length]!;
                    if (garland.shape === "flag") {
                        for (let d = 0; d < 3; d++) g.fillRect(x + i + d, hang + d, 5 - d * 2, 1);
                        return;
                    }
                    g.fillRect(x + i, hang, 2, 3);
                    if ((n + Math.floor(tick / 4)) % 3) return;
                    g.globalAlpha = 0.35;
                    g.fillRect(x + i - 1, hang - 1, 4, 5);
                    g.globalAlpha = 1;
                });
                if (season !== "halloween") return;
                g.globalAlpha = 0.8;
                if (!backWall(c - 1, r)) map(g, WEB, x, y);
                if (!backWall(c + 1, r)) map(g, WEB.map((row) => [...row].reverse().join("")), x + TILE - WEB[0]!.length, y);
                g.globalAlpha = 1;
            };
            if (hold && standsUp(l, c, r)) hold(r, draw);
            else draw();
        }
}

const BAT: readonly PixelMap[] = [
    ["K....K.K....K", "KK...KKK...KK", "KKKKKKKKKKKKK", "KKKKKRKRKKKKK", "K.K.KKKKK.K.K"],
    [".............", ".....K.K.....", "..KKKKKKKKK..", ".KKKKRKRKKKK.", "KKK.KKKKK.KKK"],
];

const FLAKES: readonly PixelMap[] = [
    ["W.W.W", ".WWW.", "WW.WW", ".WWW.", "W.W.W"],
    [".W.", "WWW", ".W."],
    [".W.", "W.W", ".W."],
];
const DAY_FLAKES: readonly PixelMap[] = FLAKES.map((f) => f.map((row) => row.replaceAll("W", "B")));

/** Over the sky, behind the room: snow in December, bats in October, fireworks around new year. `w x h` = art px. */
export function drawSeasonSky(g: CanvasRenderingContext2D, season: Season, w: number, h: number, sec: number, night: boolean) {
    if (season === "xmas") {
        // six-armed enough to not pass for a star; white by night, outlined in blue on the pale day sky
        for (let i = 0, n = Math.min(110, Math.round((w * h) / 1800)); i < n; i++) {
            const y = Math.round((((hash2(i, 2, 71) % (h + 12)) + sec * (6 + (hash2(i, 3, 71) % 9))) % (h + 12)) - 6);
            const x = Math.round((hash2(i, 4, 71) % Math.max(1, w)) + Math.sin(sec * 0.7 + i) * 4);
            map(g, (night ? FLAKES : DAY_FLAKES)[hash2(i, 1, 71) % FLAKES.length]!, x, y);
        }
    } else if (season === "halloween") {
        for (let i = 0; i < 6; i++) {
            const span = w + 40;
            const x = ((hash2(i, 5, 73) % span) + sec * (9 + (i % 3) * 4)) % span;
            const y = (hash2(i, 6, 73) % Math.max(1, h)) + Math.sin(sec * 2 + i * 2) * 6;
            const frame = BAT[Math.floor(sec * 5 + i) % 2]!;
            // lilac against the night, so they don't vanish into it
            map(g, night ? frame.map((row) => row.replaceAll("K", "V")) : frame, x - 20, y);
        }
    } else if (season === "newyear") {
        // each launcher bursts every few seconds somewhere new
        for (let i = 0; i < 4; i++) {
            const t = sec + i * 1.3;
            const burst = Math.floor(t / 4);
            const age = (t % 4) / 1.6;
            if (age > 1) continue;
            const x = hash2(burst, i, 75) % Math.max(1, w);
            const y = hash2(burst, i + 9, 75) % Math.max(1, Math.round(h * 0.6));
            const colors = night ? ["#ffd56b", "#ff9ec7", "#8fd0ff", "#b9ffcf"] : ["#e0762a", "#e0507a", "#4a7ee0", "#2f9f6f"];
            g.fillStyle = colors[hash2(burst, i, 77) % colors.length]!;
            g.globalAlpha = 1 - age * age;
            for (let k = 0; k < 24; k++) {
                const a = (k / 24) * Math.PI * 2;
                const r = (k % 2 ? 22 : 13) * Math.sqrt(age);
                g.fillRect(Math.round(x + Math.cos(a) * r), Math.round(y + Math.sin(a) * r + age * age * 8), 2, 2);
            }
            g.globalAlpha = 1;
        }
    }
}
