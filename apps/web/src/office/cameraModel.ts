// The office camera: zoom (whole device pixels per art pixel, so pixels stay square) and pan (the room's top-left
// corner inside the view, in CSS pixels). Pure, so it can be tested.

/** Room around the room (art px) the camera frames too: the sky above, the building below. */
export type Pad = { top: number; right: number; bottom: number; left: number };
/** The viewport (CSS px), the device pixel ratio, the room's art size (art px) and the outside framed around it. */
export type View = { w: number; h: number; dpr: number; artW: number; artH: number; pad?: Pad; cover?: Cover };
/** How much of the view (CSS px) a card over the room hides. While there is one, any spot of the room can be brought
 *  to the middle of what it leaves free, also one by a wall. */
export type Cover = { right: number; bottom: number };

const NO_PAD: Pad = { top: 0, right: 0, bottom: 0, left: 0 };
/** `scale` device px per art px; `x`/`y` where the room's top-left sits in the view (CSS px). */
export type Cam = { scale: number; x: number; y: number };

/** Largest canvas we let a zoom create (device px), so deep zoom can't exhaust memory. */
const MAX_CANVAS_PX = 16_000_000;

/** The biggest whole scale at which the full room, with its padding, fits. */
export function fitScale(v: View): number {
    const p = v.pad ?? NO_PAD;
    return Math.max(1, Math.floor(Math.min((v.w * v.dpr) / (v.artW + p.left + p.right), (v.h * v.dpr) / (v.artH + p.top + p.bottom))));
}

/** How far in you can zoom: four times the fit, as long as the canvas stays reasonable. */
export function maxScale(v: View): number {
    const byMemory = Math.floor(Math.sqrt(MAX_CANVAS_PX / Math.max(1, v.artW * v.artH)));
    return Math.max(fitScale(v), Math.min(fitScale(v) * 4, byMemory));
}

/**
 * Keeps the room (with its padding) on screen: centered on an axis where it fits, edge to edge where it is bigger than the view.
 * `snap: false` keeps an in-between scale, for the moment a pinch is under way (it snaps to a whole one at the end).
 */
export function clampCam(c: Cam, v: View, snap = true): Cam {
    const scale = Math.max(1, Math.min(maxScale(v), snap ? Math.round(c.scale) : c.scale));
    const p = v.pad ?? NO_PAD;
    const px = (art: number) => (art * scale) / v.dpr;
    // the framed box is the room plus its padding; the room sits `before` px into it
    const axis = (pos: number, room: number, before: number, after: number, view: number) => {
        if (v.cover) return Math.min(view / 2, Math.max(view / 2 - room, pos));
        const framed = room + before + after;
        const start = framed <= view ? (view - framed) / 2 : Math.min(0, Math.max(view - framed, pos - before));
        return start + before;
    };
    return { scale, x: axis(c.x, px(v.artW), px(p.left), px(p.right), v.w - (v.cover?.right ?? 0)), y: axis(c.y, px(v.artH), px(p.top), px(p.bottom), v.h - (v.cover?.bottom ?? 0)) };
}

/** The whole room, centered (also behind a card: opening one does not move it). */
export function fitCam(v: View): Cam {
    return clampCam({ scale: fitScale(v), x: 0, y: 0 }, { ...v, cover: undefined });
}

/** Zooms to `scale` keeping the art under the view point (px, py) where it is. */
export function zoomAt(c: Cam, v: View, scale: number, px: number, py: number, snap = true): Cam {
    const s = Math.max(1, Math.min(maxScale(v), snap ? Math.round(scale) : scale));
    const k = s / c.scale;
    return clampCam({ scale: s, x: px - (px - c.x) * k, y: py - (py - c.y) * k }, v, snap);
}

export function panBy(c: Cam, v: View, dx: number, dy: number, snap = true): Cam {
    return clampCam({ ...c, x: c.x + dx, y: c.y + dy }, v, snap);
}
