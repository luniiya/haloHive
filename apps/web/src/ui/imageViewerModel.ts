import type { ToolImage } from "@/transcript/mediaModel";

/** Every picture in the transcript, in order, each path once: what the viewer pages through. */
export function collectImages(items: readonly { kind: string; images?: readonly ToolImage[] }[]): ToolImage[] {
    const seen = new Set<string>();
    const out: ToolImage[] = [];
    for (const item of items) {
        if (item.kind !== "tool" || !item.images) continue;
        for (const image of item.images) {
            if (seen.has(image.path)) continue;
            seen.add(image.path);
            out.push(image);
        }
    }
    return out;
}

/** What a finished one-finger drag on an unzoomed picture does. */
export type Release = "prev" | "next" | "close" | "stay";

/**
 * A drag past a fifth of the screen, or a quick flick, pages sideways or (downwards) closes.
 * `vx`/`vy` are px per ms over the last moments of the drag.
 */
export function releaseAction(d: { dx: number; dy: number; vx: number; vy: number; width: number; height: number; hasPrev: boolean; hasNext: boolean }): Release {
    const sideways = Math.abs(d.dx) >= Math.abs(d.dy);
    if (sideways) {
        const far = Math.abs(d.dx) > d.width * 0.2;
        const flick = Math.abs(d.vx) > 0.45 && Math.abs(d.dx) > 24;
        if (!far && !flick) return "stay";
        if (d.dx < 0) return d.hasNext ? "next" : "stay";
        return d.hasPrev ? "prev" : "stay";
    }
    const far = d.dy > d.height * 0.18;
    const flick = d.vy > 0.45 && d.dy > 24;
    return far || flick ? "close" : "stay";
}

/** A zoomed picture: scale around the center, then moved by x/y (screen px). */
export type Zoom = { scale: number; x: number; y: number };
export const NO_ZOOM: Zoom = { scale: 1, x: 0, y: 0 };
export const MAX_SCALE = 6;

/** Keeps a zoomed picture covering the view: it can't be pushed past its own edges. */
export function clampZoom(z: Zoom, fit: { w: number; h: number }, view: { w: number; h: number }): Zoom {
    const scale = Math.min(MAX_SCALE, Math.max(1, z.scale));
    if (scale === 1) return NO_ZOOM;
    const maxX = Math.max(0, (fit.w * scale - view.w) / 2);
    const maxY = Math.max(0, (fit.h * scale - view.h) / 2);
    return { scale, x: Math.min(maxX, Math.max(-maxX, z.x)), y: Math.min(maxY, Math.max(-maxY, z.y)) };
}

/** Zooms to `scale` keeping the point under `at` (relative to the view's center) still. */
export function zoomAround(z: Zoom, scale: number, at: { x: number; y: number }): Zoom {
    const next = Math.min(MAX_SCALE, Math.max(1, scale));
    const k = next / z.scale;
    return { scale: next, x: at.x - (at.x - z.x) * k, y: at.y - (at.y - z.y) * k };
}

/** Double tap: zoom in on the tapped spot, or back out when already zoomed. */
export function toggleZoom(z: Zoom, at: { x: number; y: number }): Zoom {
    return z.scale > 1.01 ? NO_ZOOM : zoomAround(z, 2.5, at);
}

/** Screen px per image px past which a zoomed picture shows sharp pixels instead of a smoothed blur. */
export const PIXELATE_AT = 2;

/** Whether a picture drawn `shownWidth` px wide (before zoom) at `scale` should be drawn nearest-neighbor. */
export function pixelated(scale: number, shownWidth: number, naturalWidth: number): boolean {
    if (!shownWidth || !naturalWidth) return false;
    return (shownWidth * scale) / naturalWidth >= PIXELATE_AT;
}
