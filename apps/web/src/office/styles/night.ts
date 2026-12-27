// A style's day art after dark: every texture put through the same moonlight curve. Live overlays (lamps, screens) and the lit
// elevator cab are drawn on top or left alone, so they still glow.

import type { ChairKind } from "../officeModel";
import { canvas, type Painter, type Sprite } from "../paint";
import type { ItemSprite, StyleKit } from "./types";

/** Pastel day colors sit close together near white, so plain darkening would melt them into one: a gamma curve pulls
 *  them apart first, then a plum moonlight tint is applied. */
const GAMMA = 2.6;
const FLOOR = [22, 16, 40];
const MOON = [150, 128, 196];

export function nightRgb(r: number, g: number, b: number): [number, number, number] {
    const at = (v: number, i: number) => Math.round(FLOOR[i]! + (v / 255) ** GAMMA * (MOON[i]! - FLOOR[i]!));
    return [at(r, 0), at(g, 1), at(b, 2)];
}

function dimmer() {
    const done = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>();
    return <T extends Sprite>(sprite: T): T => {
        let img = done.get(sprite.img);
        if (!img) {
            const { c, g } = canvas(sprite.img.width, sprite.img.height);
            g.drawImage(sprite.img, 0, 0);
            const data = g.getImageData(0, 0, c.width, c.height);
            const d = data.data;
            for (let i = 0; i < d.length; i += 4) if (d[i + 3]) [d[i], d[i + 1], d[i + 2]] = nightRgb(d[i]!, d[i + 1]!, d[i + 2]!);
            g.putImageData(data, 0, 0);
            done.set(sprite.img, (img = c));
        }
        return { ...sprite, img };
    };
}

/** One sprite after dark. */
export const dimSprite = <T extends Sprite>(sprite: T): T => dimmer()(sprite);

export function nightKit(day: StyleKit): StyleKit {
    const dim = dimmer();
    const item = (s: ItemSprite): ItemSprite => ({
        ...dim(s),
        ...(s.connected ? { connected: (edges) => item(s.connected!(edges)) } : {}),
        ...(s.back ? { back: dim(s.back) } : {}),
        ...(s.elevator ? { elevator: { ...s.elevator, doorL: dim(s.elevator.doorL), doorR: dim(s.elevator.doorR), frame: dim(s.elevator.frame) } } : {}),
    });
    return {
        floor: (kind, col, row) => dim(day.floor(kind, col, row)),
        wall: (mask, floorBelow) => dim(day.wall(mask, floorBelow)),
        glassWall: (mask, floorBelow) => dim(day.glassWall(mask, floorBelow)),
        item: (it) => {
            const s = day.item(it);
            return s && item(s);
        },
        chair: (kind) => dim(day.chair(kind)),
        character: day.character,
        wallCap: day.wallCap,
    };
}

// Shared day lighting is baked into the cached sprites before the moonlight pass.
// Translucent inks let the material colors show through in either palette.
const shine = "#fff9db85";
const shade = "#24173550";

export function bevel(p: Painter, x: number, y: number, w: number, h: number) {
    p.rect(x + 1, y, w - 2, 1, shine).rect(x, y + 1, 1, h - 2, "#fff8de55");
    p.rect(x + w - 2, y + 1, 2, h - 1, shade).rect(x + 1, y + h - 1, w - 2, 1, shade);
    p.px(x + 1, y, "#ffffffe0");
}

export function contact(p: Painter, x: number, y: number, w: number, depth = 3) {
    p.g.save();
    p.g.globalCompositeOperation = "destination-over";
    p.rect(x + 3, y - depth, w - 5, depth, "#21133238");
    p.rect(x, y - depth + 1, w, depth - 2, "#21133220");
    p.rect(x + 2, y - 1, w - 3, 1, "#21133218");
    p.g.restore();
}

export function lightDesk(p: Painter) {
    const { w, h } = p;
    const lip = h - 11;
    contact(p, 1, h, w - 1, 5);
    // Keep the knee opening clear while shading the recessed legs and drawer banks.
    p.g.save();
    p.g.globalCompositeOperation = "source-atop";
    p.rect(2, lip + 2, w - 4, 2, shade).rect(3, lip + 3, 1, 7, shine);
    p.rect(w - 5, lip + 2, 3, 9, shade).rect(w - 6, lip + 3, 1, 7, shine);
    p.rect(1, lip, w - 2, 1, shine).rect(2, lip, 8, 1, "#ffffffaa");
    p.rect(1, lip + 1, w - 2, 1, "#48223970").rect(w - 3, lip - 5, 2, 7, shade);
    p.rect(1, lip - 5, 1, 5, shine);
    p.g.restore();
}

// Draw these marks before the equipment so keys, bases and papers occlude the grain.
export function desktop(p: Painter, metal = false) {
    const y = p.h - 16;
    p.rect(1, y, p.w - 2, 5, metal ? "#c4efff25" : "#f3af6328");
    for (let x = 2; x < p.w - 7; x += 13) {
        p.rect(x, y + 1, 6, 1, shine).rect(x + 2, y + 3, 4, 1, "#55283d24");
        if (!metal) p.rect(x + 6, y + 2, 2, 1, "#99553240");
    }
}

export function monitor(p: Painter, x: number, y: number, w: number, h: number) {
    bevel(p, x + 1, y + 1, w - 2, h - 2);
    // The screen faces the agent. Cool spill escapes over the rear bezel.
    p.rect(x + 1, y - 1, w - 2, 1, "#70dfff50").rect(x + 2, y, w - 4, 1, "#acffff88");
    p.px(x + w - 3, y + h - 2, "#94fff3");
    if (y + h >= p.h - 16) p.rect(x + 3, p.h - 12, w - 3, 1, shade);
}

export function lightChair(p: Painter, kind: ChairKind, cx: number, frame: string, pad: string, swivelRadius: number) {
    const y = p.h - 32;
    const radius = { wooden: 6, library: 7, task: 5, mesh: 6, command: 6, racing: 7, throne: 9, swivel: swivelRadius }[kind];
    const top = Math.max(0, y + { wooden: 4, library: 3, task: 5, mesh: 2, command: 1, racing: 0, throne: -2, swivel: 3 }[kind]);
    const left = cx - radius;
    const width = radius * 2;
    bevel(p, left + 1, top + 1, width - 2, y + 12 - top);
    p.rect(left + 2, y + 12, width - 4, 1, shade);
    p.rect(left + 1, y + 14, width - 2, 1, shine).rect(left + 1, y + 16, width - 2, 1, shade);
    for (const x of [left - 1, cx + radius - 2]) {
        p.box(x, y + 10, 4, 6, pad, frame).rect(x + 1, y + 11, 2, 1, shine).rect(x + 1, y + 14, 2, 1, shade);
    }
    if (kind !== "wooden") {
        p.rect(cx - 5, y + 19, 10, 2, frame).rect(cx - 4, y + 19, 5, 1, pad);
        for (const x of [cx - 5, cx + 3]) p.rect(x, y + 20, 2, 2, frame);
    }
    contact(p, cx - 6, y + 22, 14);
}

export function lightLift(cab: Painter, frame: Painter) {
    cab.rect(8, 12, 16, 2, "#ffeb9c55").rect(9, 14, 14, 2, "#ffe68325");
    cab.rect(7, 23, 18, 1, shade).rect(7, 29, 18, 1, shine);
    frame.rect(3, 4, 25, 1, shine).rect(3, 5, 1, 25, shine);
    frame.rect(4, 8, 24, 2, shade).rect(28, 10, 2, 21, shade);
    frame.rect(30, 6, 2, 26, "#20143433").rect(27, 30, 4, 2, shade);
}
