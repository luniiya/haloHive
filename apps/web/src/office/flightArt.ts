// The art of agents messaging each other: a dashed glowing trail, what flies along it, the sparkle where it lands, and
// the little icons on the activity badges. Drawn in art pixels.

import type { PixelMap } from "./chibis";
import { arcAt, arcBetween, arcDots, arcHeading, type AgentCallKind, type FlightPhase, type Pt } from "./messageFlightModel";
import type { ActivityKind } from "./officeLiveModel";
import { mapSprite, type Sprite } from "./paint";

/** Bright core and the deeper shade around it (readable on pale floors as well as at night). */
const COLORS: Record<AgentCallKind, { core: string; deep: string }> = {
    message: { core: "#5ce1ff", deep: "#4a4fe0" },
    spawn: { core: "#ffe07a", deep: "#d97a0b" },
    inspect: { core: "#dccbff", deep: "#8a63d8" },
};

// flying to the right; mirrored for the other ways
const PLANE_LEVEL: PixelMap = [
    "ooo..........",
    "owwooo.......",
    ".owwwwooo....",
    ".osswwwwwoo..",
    "..occccwwwwoo",
    ".osswwwwwoo..",
    ".owwssooo....",
    "owsooo.......",
    "ooo..........",
];
const PLANE_CLIMB: PixelMap = [
    ".......oooo",
    "....ooowwwo",
    ".ooowwwwcwo",
    "owwwwwwcwwo",
    ".oowwwcwwo.",
    "...oocwwwo.",
    "...oscswo..",
    "...osoowo..",
    "...oo.owo..",
    ".......o...",
];
const PARCEL: PixelMap = [
    "...o...o...",
    "..owo.owo..",
    "...owcwo...",
    "ooooocooooo",
    "owwwwcwwwwo",
    "occccccccco",
    "owwwwcwwwso",
    "owwwwcwwsso",
    "owwwscsssso",
    "ooooooooooo",
];
const LENS: PixelMap = [
    "..oooo....",
    ".occcco...",
    "ocwwccco..",
    "ocwcccco..",
    "occcccco..",
    "occcccwo..",
    ".occcco...",
    "..ooooso..",
    "......oso.",
    ".......ooo",
];

const sprites = new Map<string, Sprite>();
function sprite(key: string, map: PixelMap, palette: Record<string, string>): Sprite {
    let s = sprites.get(key);
    if (!s) sprites.set(key, (s = mapSprite(map, palette)));
    return s;
}

function drawCargo(g: CanvasRenderingContext2D, kind: AgentCallKind, at: Pt, heading: Pt) {
    const { core, deep } = COLORS[kind];
    const steep = kind === "message" && Math.abs(heading.y) > Math.abs(heading.x) * 0.55;
    const map = kind === "spawn" ? PARCEL : kind === "inspect" ? LENS : steep ? PLANE_CLIMB : PLANE_LEVEL;
    const sp = sprite(`${kind}:${steep}`, map, { o: deep, w: kind === "spawn" ? "#fff3c4" : "#ffffff", s: kind === "spawn" ? "#ffcf52" : "#c3cdf2", c: kind === "spawn" ? "#ff8a3c" : core });
    g.save();
    g.translate(Math.round(at.x), Math.round(at.y));
    if (kind === "message") g.scale(heading.x < 0 ? -1 : 1, steep && heading.y > 0 ? -1 : 1);
    g.drawImage(sp.img, -Math.floor(sp.w / 2), -Math.floor(sp.h / 2));
    g.restore();
}

/** A stepped halo, so the glow keeps to the pixel grid. */
function drawGlow(g: CanvasRenderingContext2D, at: Pt, color: string, r: number, alpha: number) {
    const x = Math.round(at.x);
    const y = Math.round(at.y);
    g.fillStyle = color;
    g.globalAlpha = alpha;
    for (const k of [1, 0.7, 0.4]) {
        const a = Math.round(r * k);
        const b = Math.round(r * k * 0.6);
        g.fillRect(x - a, y - b, 2 * a, 2 * b);
        g.fillRect(x - b, y - a, 2 * b, 2 * a);
    }
    g.globalAlpha = 1;
}

function drawSparkle(g: CanvasRenderingContext2D, at: Pt, kind: AgentCallKind, t: number) {
    const { core, deep } = COLORS[kind];
    const r = 4 + Math.round(Math.sqrt(t) * 11);
    g.globalAlpha = t < 0.5 ? 1 : (1 - t) * 2;
    for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const far = i % 2 ? r * 0.7 : r;
        const x = Math.round(at.x + Math.cos(a) * far);
        const y = Math.round(at.y + Math.sin(a) * far);
        const arm = i % 2 || t > 0.6 ? 0 : 1;
        g.fillStyle = deep;
        g.fillRect(x - arm - 1, y - 1, 2 * arm + 3, 3);
        g.fillRect(x - 1, y - arm - 1, 3, 2 * arm + 3);
        g.fillStyle = i % 2 ? core : "#ffffff";
        g.fillRect(x - arm, y, 2 * arm + 1, 1);
        g.fillRect(x, y - arm, 1, 2 * arm + 1);
    }
    g.globalAlpha = 1;
}

/**
 * Draws one flight and returns where its cargo is. With `still` (reduced motion) nothing moves: the whole trail shows
 * with the cargo halfway, then fades.
 */
export function drawFlight(g: CanvasRenderingContext2D, kind: AgentCallKind, from: Pt, to: Pt, at: FlightPhase, now: number, still = false): Pt {
    const { core, deep } = COLORS[kind];
    const arc = arcBetween(from, to);
    const flying = at.phase === "fly";
    const head = still ? 1 : flying ? at.t : 1;
    const fade = flying ? 1 : Math.max(0, 1 - at.t * 2.5);
    const march = still ? 0 : Math.floor(now / 35);
    g.save();
    if (fade > 0) {
        const dots = arcDots(arc, 1).map(({ t, p }, i) => ({ t, x: Math.round(p.x), y: Math.round(p.y), dash: (((i - march) % 12) + 12) % 12 < 7 }));
        const flown = dots.filter((d) => d.t <= head);
        const dashes = flown.filter((d) => d.dash);
        // a layer at a time, so a dash's outline never covers the core of the dot before it
        g.fillStyle = core;
        g.globalAlpha = 0.08 * fade;
        for (const { x, y } of flown) {
            g.fillRect(x - 3, y - 2, 7, 5);
            g.fillRect(x - 2, y - 3, 5, 7);
        }
        g.globalAlpha = fade;
        g.fillStyle = deep;
        for (const { x, y } of dashes) {
            g.fillRect(x - 1, y, 4, 2);
            g.fillRect(x, y - 1, 2, 4);
        }
        g.fillStyle = core;
        for (const { x, y } of dashes) g.fillRect(x, y, 2, 2);
        // the way still ahead, faint
        g.fillStyle = deep;
        g.globalAlpha = 0.4;
        for (const { t, x, y, dash } of dots) if (t > head && dash) g.fillRect(x, y, 1, 1);
    }
    g.globalAlpha = 1;
    const t = still && flying ? 0.5 : head;
    const spot = arcAt(arc, t);
    if (flying) {
        drawGlow(g, spot, core, 11, 0.16);
        drawCargo(g, kind, spot, arcHeading(arc, t));
    } else if (!still && at.t < 0.55) drawSparkle(g, to, kind, at.t / 0.55);
    g.restore();
    return spot;
}

const ICONS: Record<ActivityKind, { color: string; map: PixelMap }> = {
    editing: { color: "#e0742a", map: [".....##", "....###", "...###.", "..###..", ".###...", "###....", "##....."] },
    running: { color: "#1f9d61", map: ["##.....", ".##....", "..##...", ".##....", "##.....", ".......", "...####"] },
    reading: { color: "#2f7fd6", map: [".##.##.", "#..#..#", "#..#..#", "#..#..#", "#..#..#", "###.###", "...#..."] },
    web: { color: "#0f97a8", map: ["..###..", ".#.#.#.", "#..#..#", "#######", "#..#..#", ".#.#.#.", "..###.."] },
    messaging: { color: "#4a4fe0", map: [".......", "#######", "##...##", "#.#.#.#", "#..#..#", "#######", "......."] },
    spawning: { color: "#c98a06", map: ["...#...", "...#...", "..###..", "#######", "..###..", "...#...", "...#..."] },
};

/** The 7x7 icon on an activity badge. */
export function activityIcon(kind: ActivityKind): Sprite {
    const { color, map } = ICONS[kind];
    return sprite(`icon:${kind}`, map, { "#": color });
}

/** Every pixel map here, for the test that they are drawn straight. */
export const PIXEL_MAPS: Record<string, PixelMap> = { PLANE_LEVEL, PLANE_CLIMB, PARCEL, LENS, ...Object.fromEntries(Object.entries(ICONS).map(([k, v]) => [k, v.map])) };
