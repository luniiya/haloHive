// See-through glass in the room: windows and glass walls cut real holes in the room canvas, so the live sky drawn
// behind the whole page shows through them. A sprite lists its holes; the view clears them before drawing it.

import { Painter, type Sprite } from "./paint";

export type Hole = { x: number; y: number; w: number; h: number };

/** How a style tints its glass: barely at all (the owner wants the sky seen clearly), plus a faint glint. */
export type GlassLook = { tint: string; glint: string; shade: string };
export const PIXEL_GLASS: GlassLook = { tint: "rgba(61, 142, 168, 0.05)", glint: "rgba(142, 216, 235, 0.4)", shade: "rgba(36, 76, 99, 0.45)" };
export const PASTEL_GLASS: GlassLook = { tint: "rgba(150, 205, 255, 0.04)", glint: "rgba(240, 250, 255, 0.45)", shade: "rgba(157, 132, 232, 0.35)" };

/** Clears a sprite's holes on `g` with the sprite's top-left at `(x, y)` (art px), before the sprite is drawn. */
export function punchHoles(g: CanvasRenderingContext2D, sp: Sprite & { holes?: readonly Hole[] }, x: number, y: number) {
    const holes = sp.holes;
    if (!holes?.length) return;
    g.save();
    g.globalCompositeOperation = "destination-out";
    g.fillStyle = "#000";
    for (const h of holes) g.fillRect(Math.round(x) + h.x, Math.round(y) + h.y, h.w, h.h);
    g.restore();
}

/** Paints a cleared pane like a tower window: a see-through tint, a shadow line under the frame and the tower
 *  windows' diagonal glint, once per 16 px tile so long runs read as separate panes. */
export function glaze(p: Painter, pane: Hole, look: GlassLook) {
    p.rect(pane.x, pane.y, pane.w, pane.h, look.tint);
    p.rect(pane.x, pane.y, pane.w, 1, look.shade);
    // Paired reflections taper off before the sill. Keep the sky clear between them.
    for (let x0 = pane.x; x0 < pane.x + pane.w; x0 += 32) {
        const w = Math.min(16, pane.x + pane.w - x0);
        for (let dy = 2; dy < pane.h - 1; dy++) {
            const x = w - 3 - Math.floor(dy / 2);
            if (x < 1) break;
            p.rect(x0 + x, pane.y + dy, 2, 1, look.glint);
            if (x > 4 && dy < pane.h / 2) p.px(x0 + x - 4, pane.y + dy, look.glint);
        }
    }
    p.rect(pane.x, pane.y + pane.h - 1, pane.w, 1, look.glint);
}

/** Where the glass goes in a style's wall face: the rows between the wall's cap and its baseboard. */
export type GlassFace = { top: number; bottom: number; frame: string; look: GlassLook };

/**
 * A glass wall face made from a style's own wall face: the cap and baseboard stay, the face between them becomes
 * clear glass with a frame line at each tile seam. `mask` is the wall neighbor mask (N=1, E=2, S=4, W=8).
 */
export function glassWall(face: Sprite, mask: number, at: GlassFace): Sprite & { holes: Hole[] } {
    const p = new Painter(face.w, face.h).image(face.img);
    const e = !!(mask & 2);
    const w = !!(mask & 8);
    // neighbors on a side continue the glass, so only free ends keep a solid post
    const x0 = w ? 0 : 1;
    const x1 = e ? face.w : face.w - 1;
    const pane = { x: x0, y: at.top, w: x1 - x0, h: at.bottom - at.top };
    p.g.clearRect(pane.x, pane.y, pane.w, pane.h);
    glaze(p, pane, at.look);
    // one slim mullion per tile and a rail under the cap
    p.rect(0, pane.y, 1, pane.h, at.frame);
    p.rect(pane.x, pane.y, pane.w, 1, at.frame);
    p.rect(1, pane.y + 1, 1, pane.h - 1, at.look.glint);
    p.rect(x1 - 1, pane.y + 1, 1, pane.h - 1, at.look.shade);
    p.rect(0, at.bottom, face.w, 1, at.look.shade);
    return { ...p.done(), holes: [pane] };
}

/**
 * A glass wall seen from above (a front or side wall with no face showing): the style's wall top keeps its outline,
 * inside it is tinted glass over the room's floor (the view draws the floor under it), with a mullion at each tile
 * seam like the tower windows. Sides with a wall neighbor stay open so a run of glass reads as one pane.
 */
export function glassTop(top: Sprite, mask: number, inset: number, look: GlassLook): Sprite {
    const p = new Painter(top.w, top.h).image(top.img);
    const pane = glassTopPane(top, mask, inset);
    p.g.clearRect(pane.x, pane.y, pane.w, pane.h);
    glaze(p, pane, look);
    p.rect(pane.x, pane.y, 1, pane.h, mask & 8 ? look.shade : look.glint);
    if (!(mask & 2)) p.rect(pane.x + pane.w - 1, pane.y, 1, pane.h, look.shade);
    if (!(mask & 4)) p.rect(pane.x, pane.y + pane.h, pane.w, 1, look.shade);
    return p.done();
}

/** The clear part of a glass wall top: `inset` px of outline on free sides, none where the wall goes on. */
export function glassTopPane(size: { w: number; h: number }, mask: number, inset: number): Hole {
    const x0 = mask & 8 ? 0 : inset;
    const x1 = mask & 2 ? size.w : size.w - inset;
    const y0 = mask & 1 ? 0 : inset;
    const y1 = mask & 4 ? size.h : size.h - inset;
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}
