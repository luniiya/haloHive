import { beforeEach, describe, expect, it, vi } from "vitest";

import { bowAt, CEO_H, CEO_PASTEL, CEO_PIXEL, CEO_W, ceoDeskArt, SCREENS } from "./ceoDesk";
import { FOOTPRINT, TILE } from "./officeModel";
import type { DeskActivity } from "./styles/types";

type Rect = { x: number; y: number; w: number; h: number; color: string; alpha: number };

/** A 2D context that only remembers its rects. */
function fakeCanvas() {
    const rects: Rect[] = [];
    const g = {
        fillStyle: "",
        globalAlpha: 1,
        fillRect(x: number, y: number, w: number, h: number) {
            rects.push({ x, y, w, h, color: this.fillStyle, alpha: this.globalAlpha });
        },
    };
    return { rects, g, width: 0, height: 0, getContext: () => g };
}
const inside = (r: Rect) => r.x >= 0 && r.y >= 0 && r.w > 0 && r.h > 0 && r.x + r.w <= CEO_W && r.y + r.h <= CEO_H;

beforeEach(() => {
    vi.stubGlobal("document", { createElement: fakeCanvas });
    return () => vi.unstubAllGlobals();
});

describe.each([["pastel", CEO_PASTEL], ["pixel agents", CEO_PIXEL]])("CEO desk art (%s)", (_name, ink) => {
    const live = (act: DeskActivity, tick: number, night = false) => {
        const show = fakeCanvas();
        ceoDeskArt(ink, night).overlay!(show.g as unknown as CanvasRenderingContext2D, 0, 0, tick, act);
        expect(show.g.globalAlpha).toBe(1);
        return show.rects;
    };

    it("is as wide as its tiles and stays inside its sprite, animation included", () => {
        const desk = ceoDeskArt(ink, false);
        expect([desk.w, desk.h]).toEqual([FOOTPRINT.ceo_desk.w * TILE, CEO_H]);
        const art = (desk.img as unknown as ReturnType<typeof fakeCanvas>).rects;
        expect(art.filter((r) => !inside(r))).toEqual([]);
        for (const act of ["empty", "seated", "working"] as const) for (let tick = 0; tick < 60; tick++) expect(live(act, tick).filter((r) => !inside(r))).toEqual([]);
    });

    it("leaves the place behind the desk empty: the chair is not part of the art", () => {
        const { main, left, right } = SCREENS;
        const art = (ceoDeskArt(ink, false).img as unknown as ReturnType<typeof fakeCanvas>).rects;
        // between the two wings, above the ultrawide's raised ends
        const seat = { x0: left.x + left.w + 1, x1: right.x - 1, y1: main.y - 4 };
        expect(art.filter((r) => r.x + r.w > seat.x0 && r.x < seat.x1 && r.y < seat.y1)).toEqual([]);
    });

    it("glows under the desk even with nobody there, and brighter at night", () => {
        const glow = (night: boolean) => Math.max(...live("empty", 0, night).filter((r) => r.color === ink.neon && r.y >= 39).map((r) => r.alpha));
        expect(glow(false)).toBeGreaterThan(0);
        expect(glow(true)).toBeGreaterThan(glow(false));
    });

    it("runs its screens while somebody works and freezes them while nobody is there", () => {
        const { main } = SCREENS;
        const screen = (act: DeskActivity, tick: number) => JSON.stringify(live(act, tick).filter((r) => r.x >= main.x && r.x < main.x + main.w && r.y < main.y + main.h));
        expect(screen("working", 0)).not.toBe(screen("working", 1));
        expect(screen("empty", 0)).toBe(screen("empty", 1));
    });
});

it("bows out in the middle, the same on both sides", () => {
    expect([bowAt(0), bowAt(23), bowAt(47)]).toEqual([0, 3, 0]);
    for (let x = 0; x < CEO_W; x++) expect(bowAt(x)).toBe(bowAt(CEO_W - 1 - x));
});
