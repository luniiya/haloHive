// Pixel-art renderer for the Hive outside layer: a sky that follows the local clock, drifting layered pixel
// clouds, and a dynamic skyscraper facade that reshapes itself underneath any floor layout. Everything is drawn
// on integer art pixels with smoothing disabled.

import type { PixelMap } from "./chibis";
import { cloudParallaxOffset, CLOUD_DEPTH, wrapCloud } from "./cloudParallaxModel";
import { drawSeasonSky } from "./seasonArt";
import type { Season } from "./seasonModel";
import { TILE, type Layout } from "./officeModel";
import {
    facadeSegments,
    FIRST_SLAB_H,
    FIRST_STORY_H,
    GLASS_H,
    hasLedgePlant,
    hash2,
    maxOuterFacadeRow,
    SLAB_H,
    STORY_H,
    windowState,
    type FacadeSegment,
    type OutsideTheme,
} from "./outsideModel";
import { canvas, Painter, type Sprite } from "./paint";
import type { OfficeOutside } from "./packs/types";
import type { Scheme } from "./styles/types";
import { skyAt, type Sky } from "./skyModel";

// Hand-crafted puffy pixel clouds (H = top highlight, c = bright body, s = shaded belly).
const CLOUD_LARGE: PixelMap = [
    "..............HHHHHH................",
    "............HHccccccHH..............",
    "...........HccccccccccH.............",
    "......HHHHHccccccccccccHH...........",
    "....HHcccccccccccccccccccHHH........",
    "...HccccccccccccccccccccccccHH......",
    "..HcccccccccccccccccccccccccccH.....",
    ".Hcccccccccccccccccccccccccccccs....",
    ".ccccccccccccccccccccccccccccccss...",
    "Hcccccccccccccccccccccccccccccccss..",
    "cccccccccccccccccccccccccccccccccss.",
    "cccssssssssssssssssssssssssssssssss.",
    ".sssssssssssssssssssssssssssssssss..",
];

const CLOUD_MEDIUM: PixelMap = [
    ".........HHHHH...........",
    ".......HHcccccHH.........",
    "...HHHHcccccccccHH.......",
    "..HcccccccccccccccHH.....",
    ".HccccccccccccccccccH....",
    "Hccccccccccccccccccccs...",
    "ccccccccccccccccccccccs..",
    "ccsssssssssssssssssssss..",
    ".sssssssssssssssssssss...",
];

const CLOUD_WIDE: PixelMap = [
    "............HHHHHHH...................",
    ".........HHHcccccccHHH................",
    "....HHHHHcccccccccccccHHHH............",
    "..HHccccccccccccccccccccccHHH.........",
    ".HcccccccccccccccccccccccccccHH.......",
    "Hccccccccccccccccccccccccccccccs......",
    "cccsssssssssssssssssssssssssssss......",
];

const CLOUD_SMALL: PixelMap = [
    "....HHHH......",
    "..HHccccHH....",
    ".HccccccccHH..",
    "Hcccccccccccs.",
    ".sssssssssss..",
];

const CLOUD_WISP: PixelMap = [
    "......HHHHHHHH...........",
    "...HHHccccccccHHH........",
    ".HHccccccccccccccHHH.....",
    "HcccccccccccccccccccHH...",
    ".ccsssssssssssssssssss...",
];

const CLOUD_MAPS = [CLOUD_LARGE, CLOUD_MEDIUM, CLOUD_WIDE, CLOUD_SMALL] as const;

type CloudInstance = {
    shape: number;
    /** Base X fraction in `[0, 1)` along the wrap span. */
    xFrac: number;
    /** Vertical fraction in `[0, 1)` of viewport art height. */
    yFrac: number;
    /** Horizontal drift speed in art pixels per second. */
    speed: number;
    /** Alpha (1 for crisp clouds, softer for distant wisps). */
    alpha: number;
    /** Fraction of the camera pan this cloud layer follows, for multi-layer depth. */
    depth: number;
};

const BACK_CLOUDS: readonly CloudInstance[] = [
    { shape: 0, xFrac: 0.06, yFrac: 0.08, speed: 1.5, alpha: 0.95, depth: CLOUD_DEPTH.far },
    { shape: 3, xFrac: 0.34, yFrac: 0.05, speed: 1.0, alpha: 0.9, depth: CLOUD_DEPTH.far },
    { shape: 1, xFrac: 0.72, yFrac: 0.11, speed: 1.8, alpha: 0.95, depth: 0.18 },
    { shape: 2, xFrac: 0.88, yFrac: 0.28, speed: 1.2, alpha: 0.88, depth: CLOUD_DEPTH.mid },
    { shape: 1, xFrac: 0.14, yFrac: 0.35, speed: 1.4, alpha: 0.9, depth: 0.24 },
    { shape: 0, xFrac: 0.56, yFrac: 0.44, speed: 1.1, alpha: 0.82, depth: CLOUD_DEPTH.near },
    { shape: 3, xFrac: 0.92, yFrac: 0.54, speed: 0.9, alpha: 0.8, depth: 0.28 },
    { shape: 2, xFrac: 0.22, yFrac: 0.62, speed: 1.3, alpha: 0.82, depth: CLOUD_DEPTH.near },
];

const FOREGROUND_WISPS: readonly { xFrac: number; yOffset: number; speed: number; alpha: number }[] = [
    { xFrac: 0.18, yOffset: 10, speed: 2.6, alpha: 0.34 },
    { xFrac: 0.68, yOffset: 34, speed: 2.1, alpha: 0.28 },
];

function buildCloudSprites(tint: Sky["cloud"]): { clouds: Sprite[]; wisp: Sprite } {
    const pal = { H: tint[0], c: tint[1], s: tint[2] };
    const toSprite = (map: PixelMap) => {
        const w = Math.max(...map.map((r) => r.length));
        return new Painter(w, map.length).map(0, 0, map, pal).done();
    };
    return { clouds: CLOUD_MAPS.map(toSprite), wisp: toSprite(CLOUD_WISP) };
}

/** Paints the pixel-art sky for the current hour: banded gradient, sun or moon on its arc, stars at night. */
export function renderBackdrop(w: number, h: number, sky: Sky, theme: OutsideTheme): Sprite {
    const p = new Painter(Math.max(1, w), Math.max(1, h));
    const bands = sky.sky;
    const n = bands.length;
    for (let i = 0; i < n; i++) {
        const y0 = Math.floor((i * h) / n);
        const y1 = Math.floor(((i + 1) * h) / n);
        p.rect(0, y0, w, Math.max(1, y1 - y0), bands[i]!);
    }
    // 1px dither line between adjacent bands so transitions feel soft and retro
    for (let i = 1; i < n; i++) {
        const y = Math.floor((i * h) / n);
        const prev = bands[i - 1]!;
        for (let x = (i % 2) * 2; x < w; x += 4) p.rect(x, y, 2, 1, prev);
    }

    if (sky.night > 0.25) {
        // deterministic pixel stars in the upper sky, fading in with the night
        const starAreaH = Math.max(16, Math.floor(h * 0.58));
        const count = Math.max(18, Math.min(90, Math.floor((w * starAreaH) / 700)));
        p.g.globalAlpha = Math.min(1, (sky.night - 0.25) / 0.6);
        for (let i = 0; i < count; i++) {
            const sx = hash2(i, 1, 101) % Math.max(1, w);
            const sy = hash2(i, 2, 101) % starAreaH;
            p.px(sx, sy, theme.star);
            if (hash2(i, 3, 101) % 7 === 0) {
                p.g.fillStyle = theme.celestialGlow;
                p.g.fillRect(sx - 1, sy, 3, 1);
                p.g.fillRect(sx, sy - 1, 1, 3);
            }
        }
        p.g.globalAlpha = 1;
    }
    if (sky.moon) {
        const mx = Math.floor(w * sky.moon.x) - 3;
        const my = Math.floor(h * sky.moon.y) - 3;
        p.g.fillStyle = theme.celestialGlow;
        p.g.fillRect(mx - 4, my - 3, 13, 12);
        p.g.fillRect(mx - 3, my - 4, 11, 14);
        const moon: PixelMap = ["..mmmm.", ".mmm...", "mmm....", "mm.....", "mmm....", ".mmm...", "..mmmm."];
        p.map(mx, my, moon, { m: theme.celestialCore });
    }
    if (sky.sun) {
        const sx = Math.floor(w * sky.sun.x);
        const sy = Math.floor(h * sky.sun.y);
        p.g.fillStyle = theme.celestialGlow;
        p.g.fillRect(sx - 28, sy - 12, 56, 24);
        p.g.fillRect(sx - 18, sy - 16, 36, 32);
        p.g.fillRect(sx - 10, sy - 8, 20, 16);
        p.rect(sx - 4, sy - 3, 8, 6, theme.celestialCore);
        p.rect(sx - 3, sy - 4, 6, 8, theme.celestialCore);
    }
    return p.done();
}

/** Draws a single glass pane (width `pw`, height `GLASS_H`) inside a skyscraper story. */
function drawGlassPane(
    g: CanvasRenderingContext2D,
    x: number,
    y: number,
    pw: number,
    col: number,
    story: number,
    pane: number,
    theme: OutsideTheme,
) {
    const st = windowState(col, story, pane, theme.dark);
    const bodyH = GLASS_H - 2; // leave 2px bottom spandrel sill
    const base =
        st.lit === "warm"
            ? theme.glassWarm
            : st.lit === "cool"
              ? theme.glassCool
              : st.lit === "dim"
                ? theme.glassDim
                : (col + pane) % 2 === 0
                  ? theme.glass
                  : theme.glassAlt;

    // main pane fill
    g.fillStyle = base;
    g.fillRect(x, y, pw, bodyH);

    // top overhang shadow cast directly beneath the concrete slab
    g.fillStyle = theme.glassShadow;
    g.fillRect(x, y, pw, 1);

    // optional top window blinds
    if (st.blinds > 0 && st.lit === "none") {
        g.fillStyle = theme.glassBlinds;
        g.fillRect(x, y + 1, pw, st.blinds === 2 ? 4 : 2);
    }

    // warm lit office interior highlight (ceiling lamp strip + cozy desk silhouette)
    if (st.lit === "warm" || st.lit === "cool") {
        g.fillStyle = st.lit === "warm" ? theme.glassWarmHi : theme.glassGlint;
        g.fillRect(x + 1, y + 2, Math.max(1, pw - 2), 2);
        // tiny silhouetted desk/monitor hint near bottom of lit window
        if (hash2(col, story, 88 + pane) % 2 === 0) {
            g.fillStyle = theme.mullion;
            g.fillRect(x + 1, y + bodyH - 3, Math.max(2, pw - 3), 3);
        }
    } else if (st.glint) {
        // glossy diagonal sky reflection streak across the glass curtain wall
        g.fillStyle = theme.glassGlint;
        for (let dy = 2; dy < bodyH - 1; dy++) {
            const gx = x + ((pw - 1 - Math.floor(dy / 2)) % pw);
            if (gx >= x && gx < x + pw) g.fillRect(gx, y + dy, Math.min(2, x + pw - gx), 1);
        }
    }

    // crisp spandrel / windowsill at the bottom of the glass bay
    g.fillStyle = theme.mullion;
    g.fillRect(x, y + bodyH, pw, 1);
    g.fillStyle = theme.glassShadow;
    g.fillRect(x, y + bodyH + 1, pw, 1);
}

/** Draws a tiny 4x4 pixel potted plant sitting on a concrete balcony ledge. */
function drawLedgePlant(g: CanvasRenderingContext2D, x: number, slabTopY: number, theme: OutsideTheme) {
    // pot rests right on top of the concrete slab
    g.fillStyle = theme.plantPot;
    g.fillRect(x + 1, slabTopY - 2, 3, 2);
    g.fillStyle = theme.plantLeaf;
    g.fillRect(x, slabTopY - 4, 5, 2);
    g.fillRect(x + 1, slabTopY - 5, 3, 1);
}

/**
 * Renders the complete dynamic skyscraper facade below the office layout onto an offscreen art-pixel canvas.
 * Coordinate `(0, 0)` on the returned sprite corresponds directly to layout `(0, 0)`.
 */
export function renderSkyscraperFacade(layout: Layout, maxArtY: number, theme: OutsideTheme): Sprite {
    const w = Math.max(1, layout.cols * TILE);
    const h = Math.max(layout.rows * TILE, Math.ceil(maxArtY));
    const { c, g } = canvas(w, h);
    const segments = facadeSegments(layout);
    if (!segments.length) return { img: c, w, h };

    for (const seg of segments) {
        const x0 = seg.col * TILE;
        const y0 = seg.startRow * TILE;
        const yEnd = seg.endRow !== null ? seg.endRow * TILE : h;
        if (yEnd <= y0) continue;

        g.save();
        g.beginPath();
        g.rect(x0, y0, TILE, yEnd - y0);
        g.clip();

        // fill base mullion backing so there are never any transparent cracks
        g.fillStyle = theme.mullion;
        g.fillRect(x0, y0, TILE, yEnd - y0);

        const outerL = seg.leftEdge === "outer";
        const outerR = seg.rightEdge === "outer";
        // glass pane geometry inside this 16px column:
        // outer corners get a crisp 2px architectural concrete corner pillar; interior columns have 1px mullions
        const leftTrim = outerL ? 2 : 0;
        const rightTrim = outerR ? 2 : 0;
        const pane0X = x0 + (outerL ? 2 : 1);
        const pane0W = outerL ? 5 : 6;
        const pane1X = x0 + 8;
        const pane1W = outerR ? 6 : 7;

        let story = 0;
        let y = y0;
        while (y < yEnd) {
            const slabH = story === 0 ? FIRST_SLAB_H : SLAB_H;

            // --- Concrete floor slab band ---
            if (story === 0) {
                // seam connecting cleanly to the bottom of our cutaway office floor
                g.fillStyle = theme.outline;
                g.fillRect(x0, y, TILE, 1);
                g.fillStyle = theme.slabHi;
                g.fillRect(x0, y + 1, TILE, 1);
                g.fillStyle = theme.slab;
                g.fillRect(x0, y + 2, TILE, 2);
                g.fillStyle = theme.slabShade;
                g.fillRect(x0, y + 4, TILE, 1);
            } else {
                g.fillStyle = theme.slabHi;
                g.fillRect(x0, y, TILE, 1);
                g.fillStyle = theme.slab;
                g.fillRect(x0, y + 1, TILE, 2);
                g.fillStyle = theme.slabShade;
                g.fillRect(x0, y + 3, TILE, 1);
            }

            // outer corner edges on the slab
            if (outerL) {
                g.fillStyle = theme.outline;
                g.fillRect(x0, y, 1, slabH);
                g.fillStyle = theme.pillarHi;
                g.fillRect(x0 + 1, y + (story === 0 ? 1 : 0), 1, slabH - (story === 0 ? 1 : 0));
            }
            if (outerR) {
                g.fillStyle = theme.pillarShade;
                g.fillRect(x0 + TILE - 2, y + (story === 0 ? 1 : 0), 1, slabH - (story === 0 ? 1 : 0));
                g.fillStyle = theme.outline;
                g.fillRect(x0 + TILE - 1, y, 1, slabH);
            }

            // --- Glass curtain-wall story ---
            const glassY = y + slabH;
            if (glassY < yEnd) {
                // mullions
                g.fillStyle = theme.mullion;
                g.fillRect(x0 + leftTrim, glassY, TILE - leftTrim - rightTrim, GLASS_H);
                drawGlassPane(g, pane0X, glassY, pane0W, seg.col, story, 0, theme);
                drawGlassPane(g, pane1X, glassY, pane1W, seg.col, story, 1, theme);

                // outer structural corner pillars running vertically between slabs
                if (outerL) {
                    g.fillStyle = theme.outline;
                    g.fillRect(x0, glassY, 1, GLASS_H);
                    g.fillStyle = theme.pillarHi;
                    g.fillRect(x0 + 1, glassY, 1, GLASS_H);
                }
                if (outerR) {
                    g.fillStyle = theme.pillarShade;
                    g.fillRect(x0 + TILE - 2, glassY, 1, GLASS_H);
                    g.fillStyle = theme.outline;
                    g.fillRect(x0 + TILE - 1, glassY, 1, GLASS_H);
                }
            }

            // tiny potted ledge plant sitting on the concrete slab (sparse, interior spans only)
            if (hasLedgePlant(seg, story)) {
                drawLedgePlant(g, x0 + 5, y, theme);
            }

            // subtle atmospheric depth haze on lower stories so the tower recedes into the clouds
            if (story >= 4 && seg.endRow === null) {
                const depthAlpha = Math.min(0.55, (story - 3) * 0.085);
                g.globalAlpha = depthAlpha;
                g.fillStyle = theme.mist;
                g.fillRect(x0 + (outerL ? 1 : 0), y, TILE - (outerL ? 1 : 0) - (outerR ? 1 : 0), slabH + GLASS_H);
                g.globalAlpha = 1;
            }

            y += story === 0 ? FIRST_STORY_H : STORY_H;
            story++;
        }

        // cast vertical architectural shadows from protruding adjacent wings onto recessed facades
        if (seg.leftEdge === "recessed") {
            g.fillStyle = theme.outline;
            g.fillRect(x0, y0, 1, yEnd - y0);
            g.fillStyle = theme.recessShadow;
            g.fillRect(x0 + 1, y0, 4, yEnd - y0);
            g.fillRect(x0 + 1, y0, 2, yEnd - y0);
        }
        if (seg.rightEdge === "recessed") {
            g.fillStyle = theme.outline;
            g.fillRect(x0 + TILE - 1, y0, 1, yEnd - y0);
            g.fillStyle = theme.recessShadow;
            g.fillRect(x0 + TILE - 5, y0, 4, yEnd - y0);
            g.fillRect(x0 + TILE - 3, y0, 2, yEnd - y0);
        }

        g.restore();
    }

    return { img: c, w, h };
}

export type OutsideDrawParams = {
    layout: Layout;
    /** The office pack's surroundings. */
    outside: OfficeOutside;
    /** Whether the room is in dark mode (a pack's own backdrop follows it instead of the clock). */
    dark: boolean;
    /** Local hour (0..24) the sky shows. */
    hours: number;
    season?: Season;
    /** Pixel scale (device pixels per art pixel). */
    scale: number;
    /** The room's scale when a pinch has it in between whole steps (the tower follows it); defaults to `scale`. */
    roomScale?: number;
    /** During zoom the cached ground moves with the room, leaving the sky stationary. */
    zoomGround?: HTMLElement | null;
    /** Top-left of the office room on the outside canvas, in integer device pixels. */
    roomDx: number;
    roomDy: number;
    /** Current animation timestamp in ms. */
    now: number;
    /** Current camera pan in art pixels, used to shift the cloud layers with subtle parallax. */
    camPan: { x: number; y: number };
    /** True when the user prefers reduced motion (clouds stay still). */
    reducedMotion: boolean;
};

/**
 * Stateful cache + renderer for the full-viewport outside canvas.
 * Re-renders the backdrop only on viewport/style/scheme resize and the skyscraper facade only when
 * the layout, style, scheme, or visible drop depth changes — keeping per-frame work to a handful of blits.
 */
export class OutsideRenderer {
    private minute = -1;
    private outside: OfficeOutside | null = null;
    private sky: Sky | null = null;
    private themeKey = "";
    private theme: OutsideTheme | null = null;
    private cloudSprites: { clouds: Sprite[]; wisp: Sprite } | null = null;

    private bgKey = "";
    private bgSprite: Sprite | null = null;

    private facadeLayout: Layout | null = null;
    private facadeKey = "";
    private facadeMaxY = 0;
    private facadeSprite: Sprite | null = null;
    private deepestOuterRow = 0;

    draw(g: CanvasRenderingContext2D, params: OutsideDrawParams) {
        const { layout, outside, dark, hours, season, scale, roomDx, roomDy, camPan, now, reducedMotion } = params;
        const rs = params.roomScale ?? scale;
        const cw = g.canvas.width;
        const ch = g.canvas.height;
        if (cw <= 0 || ch <= 0 || scale <= 0) return;

        // the sky only changes once a minute, so everything below is cached per minute
        const minute = Math.floor(hours * 60);
        if (minute !== this.minute || outside !== this.outside || !this.sky) {
            if (outside !== this.outside) this.themeKey = "";
            this.minute = minute;
            this.outside = outside;
            this.sky = skyAt(minute / 60, outside.scene.sky);
            this.cloudSprites = buildCloudSprites(this.sky.cloud);
            this.bgKey = "";
        }
        const sky = this.sky;
        const { scene, ground, backdrop } = outside;
        // the tower lights its windows once night falls; under a pack's own backdrop, when the room goes dark
        const night = backdrop ? dark : sky.night >= 0.5;
        const themeKey: Scheme = night ? "dark" : "light";
        if (themeKey !== this.themeKey || !this.theme) {
            this.themeKey = themeKey;
            this.theme = scene.themes[themeKey];
            this.facadeKey = "";
        }
        if (!this.cloudSprites) return;
        const theme = this.theme;
        const { clouds, wisp } = this.cloudSprites;

        const viewArtW = Math.ceil(cw / scale);
        const viewArtH = Math.ceil(ch / scale);

        const bgKey = `${themeKey}:${minute}:${viewArtW}x${viewArtH}`;
        if (!backdrop && (bgKey !== this.bgKey || !this.bgSprite)) {
            this.bgKey = bgKey;
            this.bgSprite = scene.paintSky(viewArtW, viewArtH, sky, theme);
        }

        // how far below layout y=0 the viewport reaches (in art pixels), quantized to story steps to avoid thrashing on tiny pans
        // Reserve enough depth for zooming out to one device pixel per art pixel.
        const neededArtY = params.zoomGround ? layout.rows * TILE + ch : Math.ceil((ch - roomDy) / rs) + STORY_H;
        const quantizedMaxY = Math.max(layout.rows * TILE, Math.ceil(neededArtY / (STORY_H * 2)) * (STORY_H * 2));
        if (ground && (this.facadeLayout !== layout || this.facadeKey !== themeKey || quantizedMaxY > this.facadeMaxY || !this.facadeSprite)) {
            this.facadeLayout = layout;
            this.facadeKey = themeKey;
            this.facadeMaxY = quantizedMaxY;
            this.facadeSprite = ground.render(layout, quantizedMaxY, theme);
            this.deepestOuterRow = maxOuterFacadeRow(facadeSegments(layout), layout.rows);
        }

        g.setTransform(1, 0, 0, 1, 0, 0);
        g.imageSmoothingEnabled = false;

        // 1. Sky for the hour, sun or moon, stars
        g.setTransform(scale, 0, 0, scale, 0, 0);
        const sec = reducedMotion ? 0 : now / 1000;
        if (backdrop) {
            g.save();
            backdrop(g, { w: viewArtW, h: viewArtH, hours, dark, sec });
            g.restore();
        } else {
            g.drawImage(this.bgSprite!.img, 0, 0);
            // what floats in this sky (sun, planets, seal), behind the clouds
            scene.ambience?.(g, viewArtW, viewArtH, sky, sec);
        }
        if (season) drawSeasonSky(g, season, viewArtW, viewArtH, sec, night);

        // 2. Drifting back pixel clouds (subtle parallax with camera pan, snapped to whole art pixels)
        const pan = reducedMotion ? { x: 0, y: 0 } : camPan;
        const wrapPad = 48;
        const wrapSpan = viewArtW + wrapPad * 2;
        const wrapSpanY = viewArtH + wrapPad * 2;
        for (const cl of backdrop ? [] : BACK_CLOUDS) {
            const sp = clouds[cl.shape]!;
            const off = cloudParallaxOffset(pan, cl.depth);
            const cx = Math.round(wrapCloud(cl.xFrac * wrapSpan + sec * cl.speed + off.x, wrapSpan) - wrapPad);
            const cy = Math.round(wrapCloud(cl.yFrac * viewArtH + wrapPad + off.y, wrapSpanY) - wrapPad);
            g.globalAlpha = cl.alpha * (scene.cloudFade?.(sky.night) ?? 1);
            g.drawImage(sp.img, cx, cy);
        }
        g.globalAlpha = 1;

        if (!ground || !this.facadeSprite) return;
        // 3. What the room stands on (skyscraper, cloud) locked pixel-for-pixel to the office room's exact device-pixel origin
        if (params.zoomGround) {
            const { img } = this.facadeSprite;
            img.style.transform = `translate(${-ground.pad}px, ${-ground.pad}px)`;
            params.zoomGround.replaceChildren(img);
            return;
        }
        g.setTransform(rs, 0, 0, rs, roomDx, roomDy);
        g.drawImage(this.facadeSprite.img, -ground.pad, -ground.pad);

        // 4. Subtle foreground passing cloud wisps strictly below the upper skyscraper stories (never over the office)
        const wispFloorY = this.deepestOuterRow * TILE + FIRST_STORY_H + STORY_H * 2;
        const wispScreenMinY = roomDy + wispFloorY * rs;
        if (ground.wisps && wispScreenMinY < ch) {
            g.setTransform(scale, 0, 0, scale, 0, 0);
            const wispBaseArtY = Math.round(wispScreenMinY / scale);
            const wispParallaxX = cloudParallaxOffset(pan, CLOUD_DEPTH.wisp).x;
            for (const wp of FOREGROUND_WISPS) {
                const wy = wispBaseArtY + wp.yOffset;
                if (wy >= viewArtH) continue;
                const rawX = wp.xFrac * wrapSpan + sec * wp.speed + wispParallaxX;
                const wx = Math.round(wrapCloud(rawX, wrapSpan) - wrapPad);
                g.globalAlpha = wp.alpha;
                g.drawImage(wisp.img, wx, wy);
            }
            g.globalAlpha = 1;
        }
    }
}
