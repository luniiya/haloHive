// A pack's colors: the day palette, its night, and how a color re-inks a texture. Pure, so it can be tested.

import { nightRgb } from "../styles/night";
import type { Scheme, StyleTokens } from "../styles/types";
import { BUBBLE_COLORS, ROOM_COLORS, type OfficePack, type OfficePalette } from "./types";

export const HEX = /^#[0-9a-f]{6}$/i;
export const HEX_ALPHA = /^#[0-9a-f]{6}([0-9a-f]{2})?$/i;

/** How strong a `lighting` color without its own alpha is. */
const LIGHTING_ALPHA = "1f";

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];

/** A day color under the moonlight every office gets after dark. */
export const nightHex = (hex: string): string => "#" + nightRgb(...rgb(hex)).map((v) => v.toString(16).padStart(2, "0")).join("");

/** The palette in one scheme. At night, room colors the pack did not pick are dimmed day colors. */
export function paletteFor(pack: Pick<OfficePack, "palette" | "nightPalette">, scheme: Scheme): OfficePalette {
    const day = pack.palette ?? {};
    if (scheme === "light") return day;
    const night: OfficePalette = { ...day };
    for (const key of ROOM_COLORS) if (key !== "lighting" && day[key]) night[key] = nightHex(day[key]);
    return { ...night, ...pack.nightPalette };
}

/** The wash over the room as a CSS color, or null for none. */
export const lightingOf = (p: OfficePalette): string | null => (p.lighting ? (p.lighting.length === 7 ? p.lighting + LIGHTING_ALPHA : p.lighting) : null);

/** The palette's bubble colors as tokens. */
export function bubbleTokens(p: OfficePalette): Partial<StyleTokens> {
    return Object.fromEntries(BUBBLE_COLORS.filter((key) => p[key]).map((key) => [key, p[key]]));
}

/**
 * Re-inks rows `y0..y1` of RGBA pixels: `color` becomes their average, and lighter or darker pixels stay lighter or
 * darker by as much. See-through pixels (glass, shadows) are left alone.
 */
export function tintPixels(data: Uint8ClampedArray, width: number, y0: number, y1: number, color: string): void {
    const [from, to] = [y0 * width * 4, Math.min(data.length, y1 * width * 4)];
    const light = (i: number) => 0.299 * data[i]! + 0.587 * data[i + 1]! + 0.114 * data[i + 2]!;
    let sum = 0;
    let n = 0;
    for (let i = from; i < to; i += 4) if (data[i + 3] === 255) (sum += light(i)), n++;
    if (!n) return;
    const mean = Math.max(1, sum / n);
    const ink = rgb(color);
    for (let i = from; i < to; i += 4) {
        if (data[i + 3] !== 255) continue;
        const l = light(i);
        for (let k = 0; k < 3; k++) data[i + k] = Math.round(l <= mean ? (ink[k]! * l) / mean : ink[k]! + ((255 - ink[k]!) * (l - mean)) / (255 - mean));
    }
}
