import { describe, expect, it } from "vitest";

import { chibiFor, type Facing, type Pose } from "./chibis";

describe("chibis", () => {
    it("draws every harness frame as a clean rectangle with only palette colors", () => {
        for (const h of ["claude", "codex", "agy", "grok", "copilot", "qwen", "someone-new"]) {
            const c = chibiFor(h);
            const width = c.frame("idle", 0)[0]!.length;
            for (const pose of ["idle", "work", "sleep", "walk"] as Pose[])
                for (let step = 0; step < 8; step++) {
                    const map = c.frame(pose, step);
                    for (const row of map) {
                        expect(row.length, `${h} ${pose} ${step}`).toBe(width);
                        for (const ch of row) if (ch !== ".") expect(c.palette[ch], `${h} '${ch}'`).toBeDefined();
                    }
                }
        }
    });

    describe("codex walk", () => {
        const codex = chibiFor("codex");
        const walk = (facing: Facing) => [0, 1, 2, 3].map((step) => codex.frame("walk", step, facing));
        const all = ["left", "right", "up", "down"] as const;
        const topRow = (frame: readonly string[]) => frame.findIndex((row) => /[^.]/.test(row));
        const feet = (frame: readonly string[]) => frame.at(-1)!;

        it.each(all)("strides through four different frames headed %s", (facing) => {
            const frames = walk(facing);
            expect(new Set(frames.map((f) => f.join("\n"))).size).toBe(4);
            // the legs themselves move, not only the arms
            expect(new Set(frames.map((f) => f.slice(-3).join("\n"))).size).toBe(4);
            expect(codex.frame("walk", 4, facing)).toEqual(frames[0]);
        });

        it.each(all)("bobs 1px on clean, equally sized frames with a foot on the floor headed %s", (facing) => {
            const frames = walk(facing);
            expect(frames.map(topRow)).toEqual([1, 0, 1, 0]);
            for (const f of frames) {
                expect(f).toHaveLength(19);
                expect(feet(f)).toMatch(/D/);
                for (const row of f) {
                    expect(row).toHaveLength(16);
                    for (const ch of row) if (ch !== ".") expect(codex.palette[ch], ch).toBeDefined();
                }
            }
        });

        it.each(all)("keeps its feet small and tucked under the body headed %s", (facing) => {
            const body = facing === "left" || facing === "right" ? [3, 12] : [2, 13];
            for (const f of walk(facing)) {
                for (const foot of feet(f).match(/[^.]+/g)!) expect(foot.length).toBeLessThanOrEqual(3);
                for (const row of f.slice(-2)) {
                    expect(row.search(/[^.]/)).toBeGreaterThanOrEqual(body[0]!);
                    expect(row.length - 1 - [...row].reverse().join("").search(/[^.]/)).toBeLessThanOrEqual(body[1]!);
                }
            }
        });

        it("lifts one foot, then the other", () => {
            const [, left, , right] = walk("down").map(feet);
            expect(left!.slice(8)).toBe("........");
            expect(right!.slice(0, 8)).toBe("........");
        });

        it("looks different from every side, and left mirrors right", () => {
            expect(new Set(all.map((f) => walk(f)[0]!.join("\n"))).size).toBe(4);
            expect(walk("left")).toEqual(walk("right").map((f) => f.map((row) => [...row].reverse().join(""))));
            // the screen face is not visible from behind
            expect(walk("up").flat().join("")).not.toMatch(/[Kcs]/);
        });
    });
});
