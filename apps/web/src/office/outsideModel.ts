// Pure model for the Hive's outside layer: extracts the dynamic skyscraper facade below any room shape
// (rectangles, L-shapes, notches, courtyards, twin towers), computes deterministic window lighting and
// architectural reflections, and defines per-style light/dark sky + skyscraper palettes.

import { tileAt, VOID, type Layout, type Tile } from "./officeModel";
import type { Scheme } from "./styles/types";

/** Height of the top-most floor slab right under our cutaway office floor (art px). */
export const FIRST_SLAB_H = 5;
/** Height of each repeating floor slab below story 0 (art px). */
export const SLAB_H = 4;
/** Height of each glass curtain-wall bay (art px). */
export const GLASS_H = 16;
/** Height of one repeating skyscraper story below story 0 (art px). */
export const STORY_H = SLAB_H + GLASS_H;
/** Height of story 0 (the first floor directly under the office). */
export const FIRST_STORY_H = FIRST_SLAB_H + GLASS_H;

/** How a facade column meets an adjacent column at its top edge. */
export type EdgeKind = "continuous" | "outer" | "recessed";

export type FacadeSegment = {
    col: number;
    /** Tile row where this facade begins (immediately below a solid tile at `startRow - 1`). */
    startRow: number;
    /** Tile row where this facade is occluded by another solid tile below it, or `null` if it drops to the viewport bottom. */
    endRow: number | null;
    leftEdge: EdgeKind;
    rightEdge: EdgeKind;
    /** Number of rows the left neighbor protrudes south past `startRow` (0 unless `leftEdge === "recessed"`). */
    leftProtrusion: number;
    /** Number of rows the right neighbor protrudes south past `startRow` (0 unless `rightEdge === "recessed"`). */
    rightProtrusion: number;
    topTile: Tile;
};

const isSolid = (l: Layout, c: number, r: number): boolean => tileAt(l, c, r) !== VOID;

function neighborEdge(l: Layout, nc: number, startRow: number): { edge: EdgeKind; protrusion: number } {
    if (nc < 0 || nc >= l.cols) return { edge: "outer", protrusion: 0 };
    if (isSolid(l, nc, startRow)) {
        let p = 0;
        while (startRow + p < l.rows && isSolid(l, nc, startRow + p)) p++;
        return { edge: "recessed", protrusion: p };
    }
    if (isSolid(l, nc, startRow - 1)) return { edge: "continuous", protrusion: 0 };
    return { edge: "outer", protrusion: 0 };
}

/**
 * Extracts every south-facing exterior skyscraper facade segment from the layout.
 * Works dynamically for arbitrary building shapes: rectangles, L/U/T wings, stepped terraces,
 * interior courtyards, and disconnected towers.
 */
export function facadeSegments(layout: Layout): FacadeSegment[] {
    const out: FacadeSegment[] = [];
    for (let c = 0; c < layout.cols; c++) {
        for (let r = 0; r < layout.rows; r++) {
            const topTile = tileAt(layout, c, r);
            if (topTile === VOID || isSolid(layout, c, r + 1)) continue;
            const startRow = r + 1;
            let endRow: number | null = null;
            for (let r2 = startRow; r2 < layout.rows; r2++) {
                if (isSolid(layout, c, r2)) {
                    endRow = r2;
                    break;
                }
            }
            const left = neighborEdge(layout, c - 1, startRow);
            const right = neighborEdge(layout, c + 1, startRow);
            out.push({
                col: c,
                startRow,
                endRow,
                leftEdge: left.edge,
                rightEdge: right.edge,
                leftProtrusion: left.protrusion,
                rightProtrusion: right.protrusion,
                topTile,
            });
        }
    }
    return out;
}

/** Lowest `startRow` among outer (unoccluded) facade segments, or `layout.rows` when the layout is empty. */
export function maxOuterFacadeRow(segments: readonly FacadeSegment[], fallbackRows: number): number {
    let max = 0;
    for (const s of segments) if (s.endRow === null && s.startRow > max) max = s.startRow;
    return max || fallbackRows;
}

/** Fast deterministic unsigned 32-bit hash for procedural pixel details (zero flicker across frames). */
export function hash2(a: number, b: number, seed = 0): number {
    let h = Math.imul(a + 374761393, 668265263) ^ Math.imul(b + 1274126177, 2246822519) ^ Math.imul(seed + 1, 3266489917);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return (h ^ (h >>> 16)) >>> 0;
}

export type WindowState = {
    lit: "none" | "warm" | "cool" | "dim";
    blinds: 0 | 1 | 2;
    glint: boolean;
};

/** Deterministic appearance of one glass pane (`pane` 0 or 1 inside column `col`, at `story` >= 0). */
export function windowState(col: number, story: number, pane: number, dark: boolean): WindowState {
    // cluster rooms in 2-column office suites so lit rooms feel natural rather than pure static noise
    const suite = Math.floor((col * 2 + pane) / 3);
    const suiteHash = hash2(suite, story, 11);
    const paneHash = hash2(col * 2 + pane, story, 29);
    const blindsRoll = paneHash % 9;
    const blinds: 0 | 1 | 2 = blindsRoll === 0 ? 2 : blindsRoll === 1 || blindsRoll === 2 ? 1 : 0;
    const glint = (col * 2 + pane + story * 2) % 7 === 1 || (col * 2 + pane + story * 2) % 7 === 2;

    if (dark) {
        const suiteLit = suiteHash % 10 < 4;
        if (suiteLit && paneHash % 5 !== 0) {
            const tone = suiteHash % 7;
            return { lit: tone < 4 ? "warm" : tone === 4 ? "cool" : "dim", blinds, glint: false };
        }
        if (paneHash % 17 === 0) return { lit: "dim", blinds, glint: false };
        return { lit: "none", blinds, glint };
    }

    // daytime: mostly glossy sky-reflecting glass with occasional subtle shaded/warm interiors
    const dim = suiteHash % 6 === 0 && paneHash % 3 === 0;
    return { lit: dim ? "dim" : "none", blinds, glint };
}

/** Whether a tiny architectural potted plant sits on the concrete ledge at `(col, story)`. */
export function hasLedgePlant(seg: Pick<FacadeSegment, "col" | "leftEdge" | "rightEdge">, story: number): boolean {
    if (story < 1 || story > 5) return false;
    if (seg.leftEdge !== "continuous" || seg.rightEdge !== "continuous") return false;
    return hash2(seg.col, story, 73) % 13 === 0;
}

export type OutsideTheme = {
    dark: boolean;
    /** Soft sun glow (light) or moon + starlight (dark). */
    celestialCore: string;
    celestialGlow: string;
    star: string;
    /** Skyscraper concrete floor slabs and architectural corner columns. */
    outline: string;
    slabHi: string;
    slab: string;
    slabShade: string;
    pillar: string;
    pillarHi: string;
    pillarShade: string;
    /** Glass curtain wall panes, mullions, diagonal sky glints, blinds, and lit office interiors. */
    mullion: string;
    glassShadow: string;
    glass: string;
    glassAlt: string;
    glassGlint: string;
    glassBlinds: string;
    glassDim: string;
    glassWarm: string;
    glassWarmHi: string;
    glassCool: string;
    /** Cast shadow from a protruding wing onto a recessed facade. */
    recessShadow: string;
    /** Tiny ledge plant foliage + pot. */
    plantLeaf: string;
    plantPot: string;
    /** Horizon mist color blended onto deep lower stories. */
    mist: string;
};

const PIXEL_LIGHT: OutsideTheme = {
    dark: false,
    celestialCore: "#fffbe6",
    celestialGlow: "rgba(255, 250, 224, 0.28)",
    star: "#ffffff",
    outline: "#1f3242",
    slabHi: "#ffffff",
    slab: "#e7edf5",
    slabShade: "#b4c3d4",
    pillar: "#dce5ef",
    pillarHi: "#f7fbff",
    pillarShade: "#9fb1c4",
    mullion: "#244c63",
    glassShadow: "#2a5d78",
    glass: "#3d8ea8",
    glassAlt: "#4b9eb8",
    glassGlint: "#8ed8eb",
    glassBlinds: "#2c6480",
    glassDim: "#32758f",
    glassWarm: "#ffe49e",
    glassWarmHi: "#fff6d1",
    glassCool: "#8ce2ff",
    recessShadow: "rgba(18, 34, 54, 0.34)",
    plantLeaf: "#3d9c5e",
    plantPot: "#b87449",
    mist: "#cdeefc",
};

const PIXEL_DARK: OutsideTheme = {
    dark: true,
    celestialCore: "#f5f0d8",
    celestialGlow: "rgba(220, 232, 255, 0.14)",
    star: "#dce8ff",
    outline: "#0b101c",
    slabHi: "#56637d",
    slab: "#3c465c",
    slabShade: "#242b3b",
    pillar: "#364054",
    pillarHi: "#4f5c75",
    pillarShade: "#202736",
    mullion: "#131c2e",
    glassShadow: "#101a2b",
    glass: "#1a2f47",
    glassAlt: "#1f3854",
    glassGlint: "#315378",
    glassBlinds: "#142438",
    glassDim: "#2d455e",
    glassWarm: "#eab557",
    glassWarmHi: "#ffe29c",
    glassCool: "#5ebce8",
    recessShadow: "rgba(4, 8, 18, 0.48)",
    plantLeaf: "#24573c",
    plantPot: "#5c3b28",
    mist: "#223254",
};

const PASTEL_LIGHT: OutsideTheme = {
    dark: false,
    celestialCore: "#fff9dc",
    celestialGlow: "rgba(255, 246, 214, 0.34)",
    star: "#ffffff",
    outline: "#a98ae6",
    slabHi: "#ffffff",
    slab: "#fff5fb",
    slabShade: "#dfd0ff",
    pillar: "#f5ecff",
    pillarHi: "#ffffff",
    pillarShade: "#cbb8f2",
    mullion: "#9d84e8",
    glassShadow: "#8ec5f0",
    glass: "#a8dcff",
    glassAlt: "#b9e4ff",
    glassGlint: "#e8f7ff",
    glassBlinds: "#ffc4df",
    glassDim: "#c9b6ff",
    glassWarm: "#ffe7a3",
    glassWarmHi: "#fff9db",
    glassCool: "#d6efff",
    recessShadow: "rgba(110, 78, 158, 0.24)",
    plantLeaf: "#6ec488",
    plantPot: "#f099bf",
    mist: "#f5eaff",
};

const PASTEL_DARK: OutsideTheme = {
    dark: true,
    celestialCore: "#fff0c2",
    celestialGlow: "rgba(240, 210, 255, 0.16)",
    star: "#f8e8ff",
    outline: "#1c1328",
    slabHi: "#6d5796",
    slab: "#4d3b6e",
    slabShade: "#33254a",
    pillar: "#443463",
    pillarHi: "#614c87",
    pillarShade: "#2a1f40",
    mullion: "#231936",
    glassShadow: "#1e1633",
    glass: "#2f2654",
    glassAlt: "#382d63",
    glassGlint: "#54458a",
    glassBlinds: "#261d45",
    glassDim: "#473775",
    glassWarm: "#ffd578",
    glassWarmHi: "#fff0b8",
    glassCool: "#ef8dbe",
    recessShadow: "rgba(14, 8, 26, 0.48)",
    plantLeaf: "#4a8a63",
    plantPot: "#8a4267",
    mist: "#382557",
};

/** Returns the outside sky & skyscraper palette for a style ID and color scheme. */
export function outsideTheme(styleId: string, scheme: Scheme): OutsideTheme {
    if (styleId === "pastel") return scheme === "dark" ? PASTEL_DARK : PASTEL_LIGHT;
    return scheme === "dark" ? PIXEL_DARK : PIXEL_LIGHT;
}

/** Breathing room (art px) reserved around the room in view mode so the sky & skyscraper below are visible on load. */
export const OUTSIDE_VIEW_PAD = { top: 20, right: 8, bottom: 64, left: 8 } as const;
