// Draws the pastel outside (see gardenModel): sky and floating things on the page, the cloud under the room.

import type { PixelMap } from "./chibis";
import { HALO, cloudPuffs, FLOATIES, FLOATY_COLORS, floatyAt, RIBBON_COLORS, ribbonWisps, SEAL, SEAL_INK, SUN } from "./gardenModel";
import { tileAt, TILE, VOID, wallRises, type Layout } from "./officeModel";
import { hash2 } from "./outsideModel";
import { canvas, Painter, type Sprite } from "./paint";
import { mixHex, type Sky } from "./skyModel";

// top to bottom, as the site's home page fades; at night the space theme
const DAY = ["#ffd3e8", "#f8d6f4", "#e9d6ff", "#d9dcff", "#d3e6ff", "#e6efe9", "#fff0d6"];
const NIGHT = ["#05040b", "#06050d", "#07060f", "#080711", "#090713", "#0a0815", "#0b0917"];

/** 0 by day, 1 at night, in between around dawn and dusk. */
const dusk = (sky: Sky) => Math.min(1, Math.max(0, (sky.night - 0.2) / 0.6));

const sprite = (map: PixelMap, ink: Record<string, string>): Sprite => new Painter(Math.max(...map.map((r) => r.length)), map.length).map(0, 0, map, ink).done();

export function gardenBackdrop(w: number, h: number, sky: Sky): Sprite {
    const p = new Painter(w, h);
    const night = dusk(sky);
    const bands = DAY.map((c, i) => mixHex(c, NIGHT[i]!, night));
    const edge = (i: number) => Math.floor((i * h) / bands.length);
    bands.forEach((color, i) => p.rect(0, edge(i), w, edge(i + 1) - edge(i), color));
    for (let i = 1; i < bands.length; i++) for (let x = (i % 2) * 2; x < w; x += 4) p.rect(x, edge(i), 2, 1, bands[i - 1]!);
    // the site's polka dots by day, stars by night
    if (night < 0.5) {
        p.g.globalAlpha = 0.55 * (1 - night * 2);
        for (let y = 6; y < h; y += 16) for (let x = ((y / 16) % 2) * 8 + 4; x < w; x += 16) p.rect(x, y, 2, 2, "#ffffff");
    }
    if (night < 1) drawRibbons(p.g, w, h, 1 - night);
    if (night > 0) drawSpace(p, w, h, night);
    p.g.globalAlpha = 1;
    return p.done();
}

/** Soft wavy wisps in flat steps, stronger towards the middle of each ellipse. */
function drawRibbons(g: CanvasRenderingContext2D, w: number, h: number, strength: number) {
    const { c, g: layer } = canvas(w, h);
    const img = layer.createImageData(w, h);
    const d = img.data;
    for (const wisp of ribbonWisps(w, h))
        for (let y = Math.max(0, wisp.y - wisp.ry); y < Math.min(h, wisp.y + wisp.ry); y++)
            for (let x = Math.max(0, wisp.x - wisp.rx); x < Math.min(w, wisp.x + wisp.rx); x++) {
                const e = ((x - wisp.x) / wisp.rx) ** 2 + ((y - wisp.y) / wisp.ry) ** 2;
                const step = e >= 1 ? 0 : e >= 0.6 ? 1 : e >= 0.25 ? 2 : 3;
                if (!step) continue;
                const k = (y * w + x) * 4;
                [d[k], d[k + 1], d[k + 2]] = RIBBON_COLORS[wisp.c]!;
                d[k + 3] = Math.min(150, d[k + 3]! + wisp.alpha * step * 255);
            }
    for (let i = 3; i < d.length; i += 4) d[i] = Math.round(d[i]! / 25) * 25;
    layer.putImageData(img, 0, 0);
    g.globalAlpha = strength;
    g.drawImage(c, 0, 0);
    g.globalAlpha = 1;
}

/** The site's space sky: a starfield, the milky way running diagonally down the left, a purple nebula and a few
 *  constellations. */
function drawSpace(p: Painter, w: number, h: number, night: number) {
    const g = p.g;
    const at = (i: number, salt: number, span: number) => hash2(i, salt, 31) % Math.max(1, span);
    // milky way: soft flat puffs of haze, then stars bunched along it
    const bandX = (y: number) => w * (0.08 + 0.34 * (y / h));
    g.globalAlpha = night * 0.045;
    for (let i = 0; i < 70; i++) {
        const y = at(i, 5, h);
        disc(g, bandX(y) + at(i, 6, 36) - 18, y, 8 + at(i, 7, 20), "#c9c3e8");
    }
    g.globalAlpha = night * 0.06;
    for (let i = 0; i < 14; i++) disc(g, w * 0.82 + at(i, 8, 40) - 20, h * 0.54 + at(i, 9, 30) - 15, 8 + at(i, 10, 10), i % 2 ? "#a4448f" : "#6a44a4");
    for (let i = 0, n = Math.round((w * h) / 130); i < n; i++) {
        const banded = i % 2 === 0;
        const y = at(i, 2, h);
        const x = banded ? bandX(y) + at(i, 3, 30) + at(i, 4, 30) - 30 : at(i, 1, w);
        g.globalAlpha = night * (0.25 + (at(i, 11, 100) / 100) ** 2 * 0.75);
        p.rect(x, y, i % 17 === 0 ? 2 : 1, i % 17 === 0 ? 2 : 1, i % 9 === 0 ? "#ffd9ec" : "#ffffff");
        if (i % 331 === 0) p.rect(x - 2, y, 5, 1, "#ffffff").rect(x, y - 2, 1, 5, "#ffffff");
    }
    // constellations: faint lines between square stars
    const shapes: [number, number, [number, number][]][] = [
        [0.1, 0.42, [[0, 8], [6, 2], [16, 0], [26, 4], [22, 14], [8, 14], [0, 8]]],
        [0.84, 0.76, [[0, 2], [26, 0], [20, 1], [20, 24], [20, 1], [8, 1], [6, 24]]],
        [0.86, 0.36, [[0, 0], [6, 8], [18, 8], [24, 0], [22, 18], [12, 24], [2, 18], [0, 0]]],
    ];
    for (const [fx, fy, points] of shapes) {
        const x = Math.round(w * fx);
        const y = Math.round(h * fy);
        g.globalAlpha = night * 0.3;
        g.strokeStyle = "#8f86c8";
        g.lineWidth = 0.5;
        g.beginPath();
        points.forEach(([px, py], i) => (i ? g.lineTo(x + px, y + py) : g.moveTo(x + px, y + py)));
        g.stroke();
        g.globalAlpha = night * 0.8;
        for (const [px, py] of points) p.rect(x + px - 1, y + py - 1, 2, 2, "#b9b0ee");
    }
}

/** A hard-edged pixel circle. */
function disc(g: CanvasRenderingContext2D, cx: number, cy: number, r: number, color: string) {
    g.fillStyle = color;
    for (let y = -r; y <= r; y++) {
        const half = Math.floor(Math.sqrt(r * r - y * y));
        g.fillRect(Math.round(cx) - half, Math.round(cy) + y, half * 2 + 1, 1);
    }
}

type Props = { sun: Sprite; floaties: Sprite[]; seal: Sprite; nightSeal: Sprite; halo: Sprite };
let props: Props | null = null;

function buildProps(): Props {
    return {
        sun: sprite(SUN, { r: "#ffb85c", s: "#ffe08a", e: "#5b4568", o: "#ffffff", m: "#c0587e", b: "#ff9ec7" }),
        // each shape in each color
        floaties: FLOATY_COLORS.flatMap((color) => FLOATIES.map((map) => sprite(map, { X: color, O: "#ffffff", W: "#ffffff", Y: "#fff6a8" }))),
        seal: sprite(SEAL, SEAL_INK),
        // in space it is lit by the stars only: the same pup, moonlit
        nightSeal: sprite(SEAL, Object.fromEntries(Object.entries(SEAL_INK).map(([k, ink]) => [k, mixHex(ink, "#2c2458", 0.42)]))),
        halo: sprite(HALO, SEAL_INK),
    };
}

/** The astronaut's glass bubble around the seal's head. */
function helmet(g: CanvasRenderingContext2D, cx: number, cy: number) {
    for (let y = -10; y <= 8; y++)
        for (let x = -10; x <= 10; x++) {
            const d = Math.hypot(x, y);
            if (d > 10) continue;
            g.fillStyle = d > 8.9 ? "rgba(185,168,238,0.7)" : "rgba(150,170,230,0.12)";
            g.fillRect(cx + x, cy + y, 1, 1);
        }
    g.fillStyle = "rgba(255,255,255,0.6)";
    for (const [x, y] of [[-6, -4], [-7, -3], [-7, -2], [-5, -6]] as const) g.fillRect(cx + x, cy + y, 1, 1);
}

/** Sun and floating particles by day, only the stars by night; the seal drifts past on its pillow all the time. */
export function drawGardenSky(g: CanvasRenderingContext2D, w: number, h: number, sky: Sky, sec: number) {
    const p = (props ??= buildProps());
    const night = dusk(sky);
    const at = (s: Sprite, x: number, y: number) => g.drawImage(s.img, Math.round(x), Math.round(y));
    const bob = (phase: number) => Math.round(Math.sin(sec * 0.8 + phase) * 2);
    if (night < 1) {
        g.globalAlpha = 0.85 * (1 - night);
        // one for every so much sky, so a phone is not crowded and a wide screen not empty
        for (let i = 0, n = Math.min(60, Math.round((w * h) / 3800)); i < n; i++) {
            const { x, y } = floatyAt(i, sec, w, h);
            at(p.floaties[(i * 7) % p.floaties.length]!, x, y);
        }
        g.globalAlpha = 1 - night;
        // in a corner, twice the size: on its real arc it would hide behind the room
        g.drawImage(p.sun.img, Math.round(w * 0.84), Math.round(h * 0.07) + bob(0), p.sun.w * 2, p.sun.h * 2);
    }
    g.globalAlpha = 1;
    // crosses the whole page slowly, left to right
    const span = w + 80;
    const sx = Math.round(((sec * 3 + span * 0.78) % span) - 40);
    const sy = Math.round(h * 0.3) + bob(4);
    at(night >= 0.5 ? p.nightSeal : p.seal, sx, sy);
    if (night >= 0.5) helmet(g, sx + 17, sy + 6);
    else at(p.halo, sx + 2, sy - 4);
}

/** How far the cloud reaches past the room, so its sprite is drawn that much up and to the left. */
export const CLOUD_PAD = 48;

/** The cloud around the room: its puffs merged into one shape, lit from above, with a soft outline. */
export function renderCloud(layout: Layout, night: boolean): Sprite {
    const puffs = cloudPuffs(layout);
    const w = layout.cols * TILE + CLOUD_PAD * 2;
    const h = layout.rows * TILE + CLOUD_PAD * 2;
    const { c, g } = canvas(w, h);
    const [line, shade, body, light] = night ? ["#b9a8ee", "#4a3f78", "#6a5c9c", "#8a7cc0"] : ["#e9a9cf", "#f3d3ee", "#fff0f9", "#ffffff"];
    const layer = (grow: number, dy: number, color: string) => {
        for (const p of puffs) disc(g, p.x + CLOUD_PAD, p.y + CLOUD_PAD + dy, p.r + grow, color);
    };
    layer(1, 0, line);
    layer(0, 0, shade);
    // each tone is the same shape, smaller and higher: round bellies shaded underneath
    layer(-2, -3, body);
    layer(-9, -7, light);
    // nothing behind the room itself: its windows are see-through and should show sky
    for (let r = 0; r < layout.rows; r++) for (let c = 0; c < layout.cols; c++) if (tileAt(layout, c, r) !== VOID || wallRises(layout, c, r)) g.clearRect(c * TILE + CLOUD_PAD, r * TILE + CLOUD_PAD, TILE, TILE);
    return { img: c, w, h };
}
