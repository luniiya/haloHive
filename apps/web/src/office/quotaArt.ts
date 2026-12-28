// What the quota states look like: sirens and an alarm sign, or a full fuel gauge. Painted live (they shine, so night does not
// dim them); where they hang and how they move is in quotaModel.

import { clipToLit, type Light } from "./lightsModel";
import { TILE, type Layout } from "./officeModel";
import { alarmPulse, beamAngle, motesAt, SIGN_W, type QuotaSpots, type Spot } from "./quotaModel";

type G = CanvasRenderingContext2D;
const dot = (g: G, x: number, y: number, color: string, w = 1, h = 1) => {
    g.fillStyle = color;
    g.fillRect(x, y, w, h);
};
/** A box with its corners cut. */
const box = (g: G, x: number, y: number, w: number, h: number, fill: string, line: string) => {
    dot(g, x + 1, y, line, w - 2, h);
    dot(g, x, y + 1, line, w, h - 2);
    dot(g, x + 1, y + 1, fill, w - 2, h - 2);
};

const TINY: Record<string, string[]> = {
    "7": ["###", "..#", ".#.", ".#.", ".#."],
    A: [".#.", "#.#", "###", "#.#", "#.#"],
    D: ["##.", "#.#", "#.#", "#.#", "##."],
    E: ["###", "#..", "##.", "#..", "###"],
    F: ["###", "#..", "##.", "#..", "#.."],
    L: ["#..", "#..", "#..", "#..", "###"],
    O: ["###", "#.#", "#.#", "#.#", "###"],
    Q: ["###", "#.#", "#.#", "###", "..#"],
    T: ["###", ".#.", ".#.", ".#.", ".#."],
    U: ["#.#", "#.#", "#.#", "#.#", "###"],
};
const BOLT = ["...##", "..##.", ".##..", "#####", "..##.", ".##..", "##..."];
const ZERO = [".###.", "##.##", "##.##", "##.##", "##.##", "##.##", ".###."];
const PERCENT = ["##..#", "##.##", "...#.", "..#..", ".#...", "##.##", "#..##"];

const stamp = (g: G, rows: readonly string[], x: number, y: number, color: string) =>
    rows.forEach((row, j) => [...row].forEach((c, i) => c === "#" && dot(g, x + i, y + j, color)));
/** Tiny capitals, 4 pixels apart. */
const write = (g: G, text: string, x: number, y: number, color: string) => [...text].forEach((c, i) => TINY[c] && stamp(g, TINY[c], x + i * 4, y, color));

const INK = "#1b1020";
/** Top-left of something hung on a wall face, clear of the wall's cap. */
const hung = (spot: Spot) => ({ x: spot.col * TILE, y: (spot.row - 1) * TILE + 7 });

/** The alarm: hazard stripes, a flat battery and what is wrong running through. */
export function drawAlarm(g: G, spot: Spot, ms: number, still: boolean) {
    const { x, y } = hung(spot);
    const w = SIGN_W * TILE;
    const pulse = alarmPulse(ms, still);
    dot(g, x - 1, y - 1, `rgba(255, 40, 60, ${0.25 + pulse * 0.4})`, w + 2, 22);
    box(g, x, y, w, 20, "#3a0a1a", INK);
    const roll = still ? 0 : Math.floor(ms / 160);
    for (let row = 0; row < 2; row++) for (let i = 1; i < w - 1; i++) dot(g, x + i, y + 1 + row, (i + row + roll) % 6 < 3 ? "#ffc53d" : INK);
    const hot = pulse > 0.35 ? "#ff5a66" : "#e02a44";
    stamp(g, BOLT, x + 5, y + 4, pulse > 0.35 ? "#ffe27a" : "#ffb52e");
    stamp(g, ZERO, x + 13, y + 4, hot);
    stamp(g, PERCENT, x + 20, y + 4, hot);
    dot(g, x + 1, y + 12, "#14060f", w - 2, 7);
    g.save();
    g.beginPath();
    g.rect(x + 2, y + 12, w - 4, 7);
    g.clip();
    if (still) write(g, "QUOTA", x + 6, y + 13, "#ff5a66");
    else {
        const text = "OUT OF QUOTA";
        const lap = text.length * 4 + 10;
        const at = Math.floor(ms / 110) % lap;
        for (const k of [0, 1]) write(g, text, x + 3 - at + k * lap, y + 13, "#ff5a66");
    }
    g.restore();
}

/** The fuel gauge: every cell full and softly alight. */
export function drawGauge(g: G, spot: Spot, ms: number, still: boolean) {
    const { x, y } = hung(spot);
    const w = SIGN_W * TILE;
    const breath = still ? 0.5 : 0.5 - 0.5 * Math.cos((ms / 5200) * Math.PI * 2);
    dot(g, x - 1, y - 1, `rgba(70, 245, 165, ${0.15 + breath * 0.25})`, w + 2, 21);
    box(g, x, y, w, 19, "#0f3a35", "#0a2226");
    dot(g, x + 2, y + 1, "#2b6f60", w - 4);
    write(g, "7D", x + 3, y + 3, "#eafff4");
    write(g, "FUEL", x + 14, y + 3, "#8dffc9");
    // the canister, lying on its side, with its valve to the right
    box(g, x + 2, y + 9, 26, 8, "#06211f", "#79c9ad");
    dot(g, x + 28, y + 11, "#79c9ad", 2, 4);
    const lit = still ? -1 : Math.floor(ms / 320) % 9;
    for (let i = 0; i < 6; i++) {
        const cx = x + 4 + i * 4;
        dot(g, cx, y + 11, i === lit ? "#8dffc4" : "#35dc8c", 3, 4);
        dot(g, cx, y + 11, "#c9ffe4", 3);
        dot(g, cx, y + 14, "#18a86a", 3);
    }
}

export function drawMotes(g: G, spot: Spot, ms: number, still: boolean) {
    const cx = (spot.col + SIGN_W / 2) * TILE;
    const cy = hung(spot).y + 9;
    for (const m of motesAt(ms, still)) {
        g.globalAlpha = m.alpha;
        if (m.big) {
            dot(g, cx + m.x - 1, cy + m.y, "#5df5ab", 3);
            dot(g, cx + m.x, cy + m.y - 1, "#5df5ab", 1, 3);
        }
        dot(g, cx + m.x, cy + m.y, m.big ? "#f0fff7" : "#6bffb8");
    }
    g.globalAlpha = 1;
}

/** A spinning wall siren: the lamp inside its red dome comes round to the front as the beam crosses the room. */
export function drawBeacon(g: G, spot: Spot, ms: number, i: number, still: boolean) {
    const x = spot.col * TILE + 1;
    const y = hung(spot).y;
    const angle = still ? Math.PI / 2 : beamAngle(ms, i);
    const front = Math.sin(angle);
    dot(g, x - 1, y + 1, `rgba(255, 50, 70, ${0.12 + front * 0.25})`, 16, 10);
    dot(g, x + 1, y - 1, `rgba(255, 50, 70, ${0.12 + front * 0.25})`, 12, 14);
    // dome
    dot(g, x + 4, y, INK, 6);
    dot(g, x + 3, y + 1, INK, 8);
    dot(g, x + 2, y + 2, INK, 10, 8);
    dot(g, x + 4, y + 1, "#ff5166", 6);
    dot(g, x + 3, y + 2, "#e3203f", 8, 7);
    dot(g, x + 3, y + 7, "#a50f30", 8, 2);
    // the lamp and its mirror
    const lamp = Math.round(x + 6 + Math.cos(angle) * 3);
    dot(g, lamp - 1, y + 2, "#ff8a7a", 4, 6);
    dot(g, lamp, y + 3, front > 0.6 ? "#fffbe8" : "#ffd0a8", 2, 4);
    dot(g, x + 4, y + 2, "rgba(255, 255, 255, 0.75)", 1, 3);
    // bracket
    box(g, x, y + 9, 14, 5, "#565d78", INK);
    dot(g, x + 1, y + 10, "#aab2d0", 12);
    dot(g, x + 2, y + 12, INK);
    dot(g, x + 11, y + 12, INK);
}

const BEAM_R = 150;
/** Half the angle a beam opens to. */
const BEAM_HALF = 0.3;

/** The alarm over the whole room: everything washed in pulsing crimson, and each siren's beam sweeping the floor. */
export function drawRedAlert(g: G, l: Layout, spots: QuotaSpots, ms: number, still: boolean, dark: boolean) {
    g.save();
    // only over what is drawn: windows keep showing the sky
    g.globalCompositeOperation = "source-atop";
    dot(g, 0, 0, `rgba(215, 0, 40, ${(dark ? 0.16 : 0.12) + 0.14 * alarmPulse(ms, still)})`, l.cols * TILE, l.rows * TILE);
    g.restore();
    if (still) return;
    spots.beacons.forEach((spot, i) => {
        const light: Light = { x: (spot.col + 0.5) * TILE, y: spot.row * TILE - 3, r: BEAM_R, rgb: "", strength: 0, floor: (spot.row + 2) * TILE };
        const angle = beamAngle(ms, i);
        const from = Math.max(0.03, angle - BEAM_HALF);
        const to = Math.min(Math.PI - 0.03, angle + BEAM_HALF);
        // it fades as it turns along the wall, so a sweep never pops in or out
        const power = Math.sin(angle);
        g.save();
        g.globalCompositeOperation = "source-atop";
        clipToLit(g, l, light);
        for (const share of [1, 0.72, 0.45]) {
            const r = BEAM_R * share;
            g.fillStyle = `rgba(255, 45, 60, ${(dark ? 0.17 : 0.15) * power})`;
            for (let dy = 1; dy < r * 0.82; dy++) {
                const half = r * Math.sqrt(1 - (dy / (r * 0.82)) ** 2);
                const depth = dy / 0.82;
                const a = Math.max(-half, depth / Math.tan(to));
                const b = Math.min(half, depth / Math.tan(from));
                if (b > a) g.fillRect(Math.round(light.x + a), light.y + dy, Math.round(b - a), 1);
            }
        }
        g.restore();
    });
}
