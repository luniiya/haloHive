// A thin glass partition: one tile, a pane in a slim frame, tinted like the style's glass walls (no sky holes, it
// stands inside the room, so the floor shows through). Runs of them join into one screen: each tile draws its own
// pane edge to edge.

import { glaze, type GlassLook } from "./glass";
import { Painter, type Sprite } from "./paint";

/** Frame colors from the style: `frame` is the outline and rails, `hi` the lit top edge. */
export type PartitionInk = { frame: string; hi: string };

const H = 28;
/** Where the tile itself starts inside the sprite (the pane rises over the tile above). */
const TILE_TOP = H - 16;
const SHADOW = "rgba(20, 16, 30, 0.14)";

/** `rot` 0: the pane runs across the tile (left to right, you see its face). 1: it runs along it, seen edge on. */
export function partitionArt(rot: number, look: GlassLook, ink: PartitionInk): Sprite {
    const p = new Painter(16, H);
    if (rot % 2 === 0) {
        const top = 10;
        const foot = H - 5;
        p.rect(0, foot + 2, 16, 2, SHADOW).rect(2, foot + 2, 14, 1, SHADOW);
        glaze(p, { x: 1, y: top + 1, w: 14, h: foot - top - 1 }, look);
        p.rect(0, top, 1, foot - top, ink.frame).rect(15, top, 1, foot - top, ink.frame);
        p.rect(1, top + 1, 1, foot - top - 1, look.glint).rect(14, top + 1, 1, foot - top - 1, look.shade);
        for (const y of [top, foot + 1]) {
            p.rect(0, y - 2, 16, 3, ink.frame).rect(0, y - 2, 16, 1, ink.hi);
            p.rect(0, y - 1, 16, 1, look.glint);
        }
        for (const x of [1, 12]) p.rect(x, foot + 2, 3, 1, ink.frame);
    } else {
        const top = TILE_TOP - 12;
        p.rect(9, top + 4, 3, H - top - 4, SHADOW).rect(9, top + 3, 2, H - top - 4, SHADOW);
        p.rect(6, top, 1, H - top - 2, ink.frame).rect(9, top, 1, H - top - 2, ink.frame);
        p.rect(7, top, 2, H - top - 2, look.tint).rect(7, top, 1, H - top - 2, ink.hi);
        p.rect(8, top, 1, 14, look.glint).rect(8, top + 14, 1, 12, look.shade);
        p.rect(6, top, 4, 1, ink.hi).rect(6, top + 13, 4, 1, ink.frame);
        p.box(5, H - 5, 6, 4, ink.frame, ink.frame).rect(6, H - 5, 4, 1, ink.hi);
    }
    return p.done();
}
