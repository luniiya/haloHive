import { beforeEach, describe, expect, it, vi } from "vitest";

import { en } from "../i18n/en";
import { crystalBob, jellyDepth, neonRgb } from "./auraLamps";
import { ITEM_LABEL } from "./deskConfigModel";
import { lampArt } from "./lamps";
import { LEISURE_PASTEL, LEISURE_PIXEL } from "./leisure";
import { categoriesFor } from "./OfficeEditBar";
import { FOOTPRINT } from "./officeModel";
import { officeFor } from "./packs";

const KINDS = ["plasma_orb", "sunset_lamp", "crystal_obelisk", "neon_pillar", "jellyfish_lamp"] as const;

type Fill = [x: number, y: number, w: number, h: number, color: string];
/** A canvas that only writes down what is filled on it. */
function fakeCanvas() {
    const fills: Fill[] = [];
    const g = {
        fillStyle: "",
        fillRect(x: number, y: number, w: number, h: number) {
            fills.push([x, y, w, h, this.fillStyle]);
        },
    };
    return { fills, g, width: 0, height: 0, getContext: () => g };
}

beforeEach(() => {
    vi.stubGlobal("document", { createElement: fakeCanvas });
    return () => vi.unstubAllGlobals();
});

describe("aura lamp catalog", () => {
    it("offers all five under Lights, named and one tile big", () => {
        const lights = categoriesFor(officeFor("pastel"), []).find((c) => c.id === "lights")!;
        expect(lights.cards.flatMap((c) => ("item" in c ? [c.item] : []))).toEqual(expect.arrayContaining([...KINDS]));
        for (const kind of KINDS) {
            expect(FOOTPRINT[kind]).toEqual({ w: 1, h: 1 });
            expect(en[ITEM_LABEL[kind]]).toBeTruthy();
        }
    });
});

describe.each([["pastel", LEISURE_PASTEL.line], ["pixel agents", LEISURE_PIXEL.line]])("aura lamp art (%s)", (_name, line) => {
    const frame = (kind: (typeof KINDS)[number], tick: number) => {
        const show = fakeCanvas();
        lampArt(line)[kind].overlay!(show.g as unknown as CanvasRenderingContext2D, 0, 0, tick, "empty");
        return show.fills;
    };

    it.each(KINDS)("keeps %s alive with nobody near, inside its own sprite", (kind) => {
        const lamp = lampArt(line)[kind];
        expect(lamp.live).toBe(true);
        const frames = Array.from({ length: 48 }, (_, tick) => frame(kind, tick));
        expect(new Set(frames.map((f) => JSON.stringify(f))).size).toBeGreaterThan(8);
        for (const [x, y, w, h] of frames.flat()) {
            expect([x, y, w, h].every(Number.isInteger)).toBe(true);
            expect(x >= 0 && y >= 0 && x + w <= lamp.w && y + h <= lamp.h, `${x},${y} ${w}x${h}`).toBe(true);
        }
        expect(frame(kind, 7)).toEqual(frame(kind, 7));
    });
});

describe("aura lamp motion", () => {
    it("floats the crystal gently, a pixel at a time", () => {
        const path = Array.from({ length: 41 }, (_, tick) => crystalBob(tick));
        expect([Math.min(...path), Math.max(...path)]).toEqual([0, 4]);
        path.slice(1).forEach((at, i) => expect(Math.abs(at - path[i]!)).toBeLessThanOrEqual(1));
    });

    it("sends the jellyfish past each other", () => {
        expect(jellyDepth(0, 0)).toBe(0);
        expect(jellyDepth(0, 1)).toBe(13);
        expect(jellyDepth(18, 0)).toBeGreaterThan(jellyDepth(18, 1));
    });

    it("loops the neon from magenta to cyan and back", () => {
        expect(neonRgb(0)).toBe("255, 45, 175");
        expect(neonRgb(0.5)).toBe("35, 225, 255");
        expect(neonRgb(1)).toBe(neonRgb(0));
    });
});
