// The couch, drawn once for every facing from a small palette so both styles share one shape: a high back, two seat
// cushions and padded arms, in the soft blue-violet of the cousin's couch. `rot` 0 faces down (toward you), 1 right,
// 2 up (you see its back), 3 left. Facing down/up it covers 2x1 tiles, sideways 1x2.

import { Painter, type Sprite } from "./paint";

export type CouchInk = { line: string; back: string; backLit: string; seat: string; seatLit: string; arm: string; shadow: string };

/** Fabric of the cousin's couch; the pixel style uses it as is. */
export const COUCH_BLUE: CouchInk = { line: "#2f3860", back: "#5b6aa8", backLit: "#6c7bb8", seat: "#7383c2", seatLit: "#8a99d2", arm: "#4f5d96", shadow: "rgba(20, 16, 30, 0.16)" };

export function couchArt(rot: number, ink: CouchInk): Sprite {
    const r = ((rot % 4) + 4) % 4;
    if (r % 2 === 0) return r === 0 ? couchFront(ink) : couchBack(ink);
    return couchSide(ink, r === 3);
}

function frame(w: number, h: number, c: CouchInk): Painter {
    const p = new Painter(w, h);
    p.rect(1, h - 3, w - 1, 2, c.shadow).rect(4, h - 1, w - 5, 1, c.shadow)
        .rect(3, h - 3, w - 5, 2, c.shadow).rect(2, h - 5, w - 4, 2, c.line);
    for (const x of [2, w - 5]) p.rect(x, h - 3, 3, 2, c.line).px(x, h - 3, c.arm);
    return p;
}

// A rounded pad with a lit welt, a rolled front edge and a shaded boxing panel.
function pad(p: Painter, c: CouchInk, x: number, y: number, w: number, h: number, depth: number, top: string, front: string) {
    const edge = y + h - depth - 1;
    p.box(x, y, w, h, front, c.line)
        .rect(x + 1, y + 1, w - 2, edge - y - 1, top)
        .rect(x + 2, y + 1, w - 4, 1, c.seatLit)
        .rect(x + 1, y + 2, 1, edge - y - 2, c.seatLit)
        .rect(x + w - 2, y + 2, 1, h - 3, c.arm)
        .rect(x + 2, edge - 1, w - 4, 1, c.backLit)
        .rect(x + 2, y + h - 2, w - 4, 1, c.arm);
}

function couchFront(c: CouchInk): Sprite {
    const p = frame(32, 24, c);
    p.box(2, 3, 28, 17, c.arm, c.line);
    for (const x of [3, 16]) {
        pad(p, c, x, 3, 14, 11, 6, c.seat, c.back);
        p.rect(x + 6, 9, 2, 1, c.arm).px(x + 6, 10, c.backLit);
    }
    for (const x of [4, 15]) pad(p, c, x, 12, 12, 8, 2, c.seat, c.back);
    for (const x of [0, 26]) pad(p, c, x, 7, 6, 14, 4, c.backLit, c.back);
    return p.done();
}

function couchBack(c: CouchInk): Sprite {
    const p = frame(32, 24, c);
    for (const x of [4, 15]) pad(p, c, x, 3, 12, 8, 2, c.seat, c.back);
    for (const x of [0, 26]) pad(p, c, x, 3, 6, 18, 5, c.backLit, c.back);
    pad(p, c, 2, 7, 28, 14, 8, c.seat, c.back);
    p.rect(15, 8, 1, 11, c.arm).rect(16, 12, 1, 6, c.backLit)
        .rect(4, 18, 24, 1, c.arm).rect(4, 19, 24, 1, c.back);
    return p.done();
}

function couchSide(c: CouchInk, flip: boolean): Sprite {
    const p = frame(16, 40, c);
    const arm = flip ? 0 : 4;
    const back = flip ? 10 : 0;
    p.rect(2, 9, 12, 25, c.line);
    pad(p, c, arm, 6, 12, 8, 2, c.backLit, c.back);
    for (const y of [12, 22]) pad(p, c, flip ? 1 : 5, y, 10, 11, 2, c.seat, c.back);
    pad(p, c, back, 5, 6, 31, 4, c.backLit, c.back);
    p.rect(back + 1, 19, 4, 1, c.arm).rect(back + 2, 20, 2, 1, c.seatLit);
    pad(p, c, arm, 31, 12, 7, 2, c.backLit, c.back);
    return p.done();
}
