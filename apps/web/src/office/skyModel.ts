// The sky outside the Hive follows the local clock: night, dawn, day, sunset and dusk blend into each other,
// the sun and the moon travel across it, and stars fade in after dusk. Pure, so it can be tested by hour.

export type SkyFamily = "pixel" | "pastel";

type Bands = readonly [string, string, string, string, string, string];
type CloudTint = readonly [hi: string, body: string, shade: string];

type Key = { h: number; sky: Bands; cloud: CloudTint; night: number };

export type Sky = {
    /** Six top-to-bottom sky bands. */
    sky: Bands;
    /** Cloud highlight, body and belly colors. */
    cloud: CloudTint;
    /** 0 at full day .. 1 at full night: drives stars and lit tower windows. */
    night: number;
    /** Sun or moon center as fractions of the view (x 0..1 left to right, y 0..1 top to bottom), null when down. */
    sun: { x: number; y: number } | null;
    moon: { x: number; y: number } | null;
};

const PIXEL_NIGHT: Omit<Key, "h"> = {
    sky: ["#0a0f1f", "#101930", "#172342", "#1e2e52", "#263961", "#314773"],
    cloud: ["#324468", "#253454", "#19243d"],
    night: 1,
};
const PIXEL_DAY: Omit<Key, "h"> = {
    sky: ["#4ea8de", "#64bce8", "#7ecdf1", "#9edcf7", "#c1ebfc", "#dff4fe"],
    cloud: ["#ffffff", "#f4faff", "#c6dff0"],
    night: 0,
};
const PASTEL_NIGHT: Omit<Key, "h"> = {
    sky: ["#130d21", "#1c1330", "#261a42", "#312254", "#3d2963", "#4c3270"],
    cloud: ["#49376b", "#382854", "#271b3d"],
    night: 1,
};
const PASTEL_DAY: Omit<Key, "h"> = {
    sky: ["#8ecfff", "#a6dbff", "#c2e6ff", "#dbeeff", "#f0e8ff", "#ffeaf5"],
    cloud: ["#ffffff", "#fffaff", "#e3d9f5"],
    night: 0,
};

const KEYS: Record<SkyFamily, readonly Key[]> = {
    pixel: [
        { h: 0, ...PIXEL_NIGHT },
        { h: 5, ...PIXEL_NIGHT },
        { h: 6.5, sky: ["#2b3a6b", "#4a4f86", "#7a6a9e", "#c98a9a", "#f0a982", "#ffd29a"], cloud: ["#ffd9c2", "#e8b4b0", "#a98aa8"], night: 0.35 },
        { h: 8.5, ...PIXEL_DAY },
        { h: 17, ...PIXEL_DAY },
        { h: 19, sky: ["#3d4f8f", "#6a5d9e", "#b06a8c", "#e88a6e", "#ffb36b", "#ffd88a"], cloud: ["#ffd0a8", "#f0a88e", "#a8708a"], night: 0.3 },
        { h: 20.5, sky: ["#141b38", "#1f2650", "#33356a", "#4f4278", "#704f80", "#8f5f82"], cloud: ["#4a4a78", "#383a62", "#262845"], night: 0.8 },
        { h: 22, ...PIXEL_NIGHT },
        { h: 24, ...PIXEL_NIGHT },
    ],
    pastel: [
        { h: 0, ...PASTEL_NIGHT },
        { h: 5, ...PASTEL_NIGHT },
        { h: 6.5, sky: ["#8a7fc4", "#b29ad6", "#e0b4dc", "#ffc8d8", "#ffd9cc", "#ffeccc"], cloud: ["#fff0f4", "#ffd6e2", "#d8b0d0"], night: 0.35 },
        { h: 8.5, ...PASTEL_DAY },
        { h: 17, ...PASTEL_DAY },
        { h: 19, sky: ["#9a86d0", "#c79ad8", "#f0a8c8", "#ffbcb4", "#ffd2a8", "#ffe8c0"], cloud: ["#fff0e6", "#ffd0c8", "#d8a0bc"], night: 0.3 },
        { h: 20.5, sky: ["#2a2050", "#3d2c66", "#57397a", "#764888", "#94588e", "#b26a94"], cloud: ["#5a4680", "#46366a", "#30244c"], night: 0.8 },
        { h: 22, ...PASTEL_NIGHT },
        { h: 24, ...PASTEL_NIGHT },
    ],
};

const SUNRISE = 6;
const SUNSET = 19.5;

const hex = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));

/** Blends two `#rrggbb` colors; `t` 0 gives `a`, 1 gives `b`. */
export function mixHex(a: string, b: string, t: number): string {
    const x = hex(a);
    const y = hex(b);
    return "#" + x.map((v, i) => Math.round(v + (y[i]! - v) * t).toString(16).padStart(2, "0")).join("");
}

/** Position along a low-high-low arc for `t` in 0..1 (left horizon, top, right horizon). */
const arc = (t: number) => ({ x: 0.08 + 0.84 * t, y: 0.46 - 0.38 * Math.sin(Math.PI * t) });

/** The sky at a local hour (0..24, fractions allowed) for a style family. */
export function skyAt(hours: number, family: SkyFamily): Sky {
    const h = ((hours % 24) + 24) % 24;
    const keys = KEYS[family];
    let i = 0;
    while (i < keys.length - 2 && keys[i + 1]!.h <= h) i++;
    const a = keys[i]!;
    const b = keys[i + 1]!;
    const t = b.h === a.h ? 0 : (h - a.h) / (b.h - a.h);
    const sky = a.sky.map((c, k) => mixHex(c, b.sky[k]!, t)) as unknown as Bands;
    const cloud = a.cloud.map((c, k) => mixHex(c, b.cloud[k]!, t)) as unknown as CloudTint;
    const sunUp = h >= SUNRISE && h < SUNSET;
    const nightLen = 24 - (SUNSET - SUNRISE);
    return {
        sky,
        cloud,
        night: a.night + (b.night - a.night) * t,
        sun: sunUp ? arc((h - SUNRISE) / (SUNSET - SUNRISE)) : null,
        moon: sunUp ? null : arc((((h - SUNSET) % 24) + 24) % 24 / nightLen),
    };
}

/** Local hour of a date as a fraction (14:30 -> 14.5). */
export const localHours = (d: Date) => d.getHours() + d.getMinutes() / 60;
