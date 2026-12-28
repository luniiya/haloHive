// What an agent has in its hands during an activity, drawn over the chibi. `(x, y)` = its feet, in art pixels.

import type { Activity } from "./activityModel";
import type { Sprite } from "./paint";

/** How far an agent is off the floor right now, for the acts that are all body. */
export function antic(act: Activity["act"], tick: number): number {
    if (act === "run") return tick % 2 ? -2 : 0;
    if (act === "dance") return tick % 4 < 2 ? -2 : 0;
    if (act === "hop") return tick % 8 < 4 ? -[1, 4, 6, 4][tick % 4]! : 0;
    return 0;
}

/** The treat on a worker's desk, with a heart now and then. `(x, y)` = the worker's feet. */
export function drawServed(g: CanvasRenderingContext2D, what: NonNullable<Activity["holding"]>, x: number, y: number, tick: number) {
    drawHeld(g, { act: "wander", itemId: "", seat: { id: "", kind: "rest", itemId: "", x: 0, y: 0, layer: "front", project: null }, holding: what }, x + 6, y - 2, tick, false);
    if (tick % 24 < 10) {
        g.fillStyle = "#ff7fae";
        const rise = tick % 24;
        for (const [dx, dy, w] of [[-3, 0, 2], [1, 0, 2], [-3, 1, 6], [-2, 2, 4], [-1, 3, 2]] as const) g.fillRect(Math.round(x) + dx, Math.round(y) - 24 - rise + dy, w, 1);
    }
}

/** The item an agent carries from its inventory, at its side: the one it walks towards, else its right. */
export function drawCarried(g: CanvasRenderingContext2D, item: Sprite, x: number, y: number, left: boolean) {
    g.drawImage(item.img, Math.round(x) + (left ? -4 - item.w : 4), Math.round(y) - 1 - item.h);
}

export function drawHeld(g: CanvasRenderingContext2D, doing: Activity, x: number, y: number, tick: number, there: boolean) {
    const box = (dx: number, dy: number, w: number, h: number, color: string) => {
        g.fillStyle = color;
        g.fillRect(Math.round(x) + dx, Math.round(y) + dy, w, h);
    };
    const line = "#3a2c4f";
    if (!there && doing.act === "break") return;
    const sip = tick % 12 < 3 ? -2 : 0;
    if (doing.holding === "boba") {
        box(4, -9 + sip, 5, 7, line);
        box(5, -8 + sip, 3, 5, "#f0c9a4");
        box(5, -4 + sip, 3, 1, "#5a3a2a");
        box(6, -12 + sip, 1, 4, "#ff7fae");
    } else if (doing.holding === "coffee") {
        box(4, -7 + sip, 5, 5, line);
        box(5, -6 + sip, 3, 3, "#ffffff");
        if (!sip) box(6, -10 - (tick % 3), 1, 2, "rgba(255,255,255,0.8)");
    } else if (doing.holding === "food") {
        box(3, -5 + sip, 8, 3, line);
        box(4, -5 + sip, 6, 2, "#f2c879");
        box(5, -6 + sip, 4, 1, "#e0705a");
    }
    if (!there) return;
    if (doing.act === "dance") {
        // two music notes drifting up
        for (const [dx, phase] of [[-11, 0], [8, 5]] as const) {
            const rise = (tick + phase) % 10;
            box(dx, -18 - rise, 2, 2, "#ff9ec7");
            box(dx + 1, -23 - rise, 1, 5, "#ff9ec7");
            box(dx + 2, -23 - rise, 2, 1, "#ff9ec7");
        }
    } else if (doing.act === "chat") {
        // they take turns: a bubble with dots over whoever is talking
        const first = Math.round(doing.seat.x - 0.5) % 2 === 0;
        if ((tick % 16 < 8) !== first) return;
        box(-7, -27, 15, 9, line);
        box(-6, -26, 13, 7, "#ffffff");
        box(-1, -18, 2, 2, line);
        for (let i = 0; i <= (tick >> 1) % 3; i++) box(-4 + i * 4, -23, 2, 2, line);
    } else if (doing.act === "water") {
        box(5, -9, 6, 5, line);
        box(6, -8, 4, 3, "#8fd0ff");
        box(11, -10, 3, 1, line);
        for (let i = 0; i < 2; i++) box(13 + i, -8 + ((tick + i * 2) % 5), 1, 2, "#8fd0ff");
    } else if (doing.act === "read") {
        box(-6, -8, 12, 7, line);
        box(-5, -7, 4, 5, "#ffffff");
        box(1, -7, 4, 5, "#ffffff");
        if (tick % 24 < 2) box(-1, -9, 4, 6, "#ffffff");
    } else if (doing.act === "window" || doing.act === "fish") {
        if (tick % 32 < 8) box(7, -20, 2, 2, "#ff7fae");
    } else if (doing.act === "ping") {
        // the paddle on the table's side, swinging
        const side = x < Math.round(doing.seat.x * 16) + 1 && doing.seat.id.endsWith(":0") ? 7 : -11;
        box(side, -11 + (tick % 4 < 2 ? 0 : 2), 4, 5, "#d1495b");
        box(side + 1, -6 + (tick % 4 < 2 ? 0 : 2), 2, 2, "#7a4a2a");
    } else if (doing.act === "lift") {
        const up = tick % 8 < 4 ? -19 : -12;
        box(-10, up, 20, 2, "#6a7088");
        for (const dx of [-12, 9]) box(dx, up - 3, 3, 8, line);
    } else if (doing.act === "run") {
        // speed lines trailing behind, and sweat flying off
        for (const [dy, phase] of [[-12, 0], [-7, 2], [-3, 1]] as const) box(-13 - ((tick + phase) % 3) * 2, dy, 4, 1, "#a98ae6");
        for (const phase of [0, 3]) {
            const t = (tick + phase) % 6;
            if (t < 4) box(-8 - t * 2, -17 + t * t, 2, 3, "#5aa8ff");
        }
    }
}
