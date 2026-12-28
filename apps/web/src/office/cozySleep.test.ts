import { describe, expect, it } from "vitest";

import { chibiFor } from "./chibis";
import { bedFor, bedSpot, BLANKETS, lean, lieOn, roomFor, type Lie } from "./cozySleep";

const couch = (rot: number) => ({ kind: "sofa" as const, rot, col: 0, row: 0 });
const HARNESSES = ["claude", "codex", "agy", "grok", "copilot", "qwen", "opencode", "deepseek", "someone-new"];
const top = (map: readonly string[], x: number) => map.findIndex((row) => row[x] !== ".");

describe("asleep on the couch", () => {
    it("lies with the head at the armrest, or along a couch seen from the side", () => {
        expect([0, 1].map((n) => lieOn(couch(0), n))).toEqual(["left", "right"]);
        expect([0, 1].map((n) => lieOn(couch(2), n))).toEqual(["left", "right"]);
        for (const rot of [1, 3]) expect([0, 1].map((n) => lieOn(couch(rot), n))).toEqual(["up", "up"]);
    });

    it.each(HARNESSES)("tucks %s in up to the chin: closed eyes out, legs under the blanket", (harness) => {
        const chibi = chibiFor(harness);
        const asleep = chibi.frame("sleep", 0);
        const awake = chibi.frame("idle", 0);
        const w = asleep[0]!.length;
        const eyes = asleep.flatMap((row, y) => (row !== awake[y] ? [y] : []));
        expect(eyes.length).toBeGreaterThan(0);
        expect(Math.max(...eyes)).toBeLessThan(chibi.chin);
        for (const lie of ["left", "up"] as Lie[])
            for (const alone of [true, false])
                for (const breath of [0, 1] as const) {
                    const bed = bedFor(lie, w, chibi.chin, roomFor(lie, alone), breath);
                    expect(bed.shown).toBeLessThan(asleep.length);
                    for (const { x, y, map } of [bed.pillow, bed.blanket]) {
                        expect(x + map[0]!.length).toBeLessThanOrEqual(bed.w);
                        expect(y + map.length).toBeLessThanOrEqual(bed.h);
                        expect(new Set(map.map((r) => r.length)).size).toBe(1);
                    }
                    for (const ch of bed.blanket.map.join("").replaceAll(".", "")) expect(BLANKETS[0]).toHaveProperty(ch);
                }
    });

    it("leans the head into the pillow in one-pixel steps", () => {
        const drops = Array.from({ length: 16 }, (_, x) => lean(x, 16));
        expect([drops[0], drops[15]]).toEqual([3, 0]);
        for (let x = 1; x < 16; x++) expect(drops[x - 1]! - drops[x]!).toBeLessThanOrEqual(1);
    });

    it("lifts the blanket by a pixel with each breath, and nothing else moves", () => {
        const [out, breathed] = ([0, 1] as const).map((b) => bedFor("left", 16, 11, 32, b));
        expect(top(out!.blanket.map, 8) - top(breathed!.blanket.map, 8)).toBe(1);
        expect({ ...breathed!, blanket: null }).toEqual({ ...out!, blanket: null });
        const [low, high] = ([0, 1] as const).map((b) => bedFor("up", 16, 11, 18, b));
        expect([low!.blanket.y - high!.blanket.y, low!.h - high!.h]).toEqual([1, 0]);
    });

    it("stretches out alone, and leaves a neighbour its half", () => {
        const size = (alone: boolean) => bedFor("left", 16, 11, roomFor("left", alone), 0);
        expect(size(true).w).toBeGreaterThan(size(false).w);
        const left = bedSpot(couch(0), 0, size(false));
        const right = bedSpot(couch(0), 1, size(false));
        expect(left.x + size(false).w).toBeLessThanOrEqual(right.x);
        // alone it still stays on the couch, give or take the pillow
        expect(bedSpot(couch(0), 0, size(true)).x + size(true).w).toBeLessThanOrEqual(32);
    });
});
