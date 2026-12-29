import { describe, expect, it } from "vitest";
import { getHeadAnchor, getSprite } from "chibi-agents";

import { chibiFor, resolveChibiFlavor, type Facing, type Pose } from "./chibis";

describe("chibis", () => {
    it("draws every harness frame as a clean rectangle with only palette colors", () => {
        for (const h of ["claude", "codex", "agy", "grok", "copilot", "qwen", "gemini", "opencode", "deepseek", "someone-new"]) {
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

    describe.each(["opencode", "deepseek"])("%s", (id) => {
        const chibi = chibiFor(id);
        const all = ["left", "right", "up", "down"] as const;
        const walk = (facing: Facing) => [0, 1, 2, 3].map((step) => chibi.frame("walk", step, facing));
        const topRow = (frame: readonly string[]) => frame.findIndex((row) => /[^.]/.test(row));

        it.each(all)("strides and bobs through four clean frames headed %s", (facing) => {
            const frames = walk(facing);
            expect(new Set(frames.map((f) => f.slice(-3).join("\n"))).size).toBe(4);
            const tops = frames.map(topRow);
            expect(tops.map((y) => tops[0]! - y)).toEqual([0, 1, 0, 1]);
            for (const f of frames) {
                expect(f).toHaveLength(17);
                expect(f.at(-1)).toMatch(/[^.]/);
                for (const row of f) {
                    expect(row).toHaveLength(16);
                    for (const ch of row) if (ch !== ".") expect(chibi.palette[ch], ch).toBeDefined();
                }
            }
        });

        it("has its own front, back and sides, and left mirrors right", () => {
            expect(new Set(all.map((f) => walk(f)[0]!.join("\n"))).size).toBe(4);
            expect(walk("left")).toEqual(walk("right").map((f) => f.map((row) => [...row].reverse().join(""))));
        });

        it("moves while it works, on frames all as tall, with its head right below what is over it", () => {
            const frames = [0, 1, 2, 3].map((step) => chibi.frame("work", step));
            expect(new Set(frames.map((f) => f.join("\n"))).size).toBe(4);
            expect(new Set(frames.map((f) => f.length)).size).toBe(1);
            for (const f of frames) expect(f[chibi.above ?? 0]).toBe(chibi.frame("idle", 0)[0]);
        });

        it("keeps its face hidden when standing with its back turned", () => {
            const back = chibi.frame("idle", 0, "up");
            expect(back).not.toEqual(chibi.frame("idle", 0, "down"));
            expect(back.flat().join("")).not.toMatch(id === "deepseek" ? /[EeM]/ : /[KweE]/);
        });
    });

    describe("agy, the chrome orb", () => {
        const agy = chibiFor("agy");
        const { frames } = getSprite("gemini-classic");
        const all = ["left", "right", "up", "down"] as const;

        it("is chibi-agents' gemini-classic, and Gemini shares it", () => {
            expect(agy.palette).toEqual(getSprite("gemini-classic").palette);
            expect(agy.frame("idle", 0)).toEqual(frames.idle);
            expect(agy.frame("idle", 7)).toEqual(frames.idle2);
            expect(chibiFor("gemini")).toBe(agy);
        });

        it("wears things where chibi-agents anchors its head", () => {
            const anchor = getHeadAnchor("gemini-classic");
            const head = ({ eyes, blush: _, ...rest }: (typeof anchor)["front"]) => ({ ...rest, eyes: { x: eyes!.map(([x]) => x), y: eyes![0]![1] } });
            expect(agy.head).toEqual({ front: head(anchor.front), side: head(anchor.side!) });
            expect(!!agy.brightRims).toBe(!!anchor.brightRims);
        });

        it.each(all)("faces and walks %s with its own two-step art", (facing) => {
            expect([0, 1].map((step) => agy.frame("walk", step, facing))).toEqual([frames[`walk_${facing}`], frames[`walk_${facing}2`]]);
            expect(agy.frame("idle", 0, facing)).toEqual(frames[facing === "down" ? "idle" : `idle_${facing}`]);
        });

        it("types with a hop and a wave, and turns its back to a desk above it", () => {
            expect([0, 1, 2, 3].map((step) => agy.frame("work", step))).toEqual([frames.work, frames.work2, frames.work, frames.work3]);
            expect(agy.frame("work", 1, "up")).toEqual(frames.idle_up);
        });

        it("sleeps with its head where it stands, and its eye shut above the chin", () => {
            const asleep = agy.frame("sleep", 0);
            expect(asleep).toHaveLength(16);
            expect(asleep.slice(0, 5)).toEqual(frames.idle!.slice(0, 5));
            expect(asleep.slice(5, 12)).toEqual(frames.sleep!.slice(6, 13));
            expect(asleep.slice(12)).toEqual(frames.idle!.slice(12));
        });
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

    describe("codex idle facing", () => {
        const codex = chibiFor("codex");
        const idle = (facing: Facing) => codex.frame("idle", 0, facing);
        const all = ["left", "right", "up", "down"] as const;

        it.each(all)("draws clean, palette-only %s idle frames", (facing) => {
            for (const row of idle(facing)) {
                expect(row).toHaveLength(16);
                for (const ch of row) if (ch !== ".") expect(codex.palette[ch], ch).toBeDefined();
            }
        });

        it("turns its back when standing headed up, with no face screen or chest mark", () => {
            const back = idle("up");
            expect(back).not.toEqual(idle("down"));
            expect(back.flat().join("")).not.toMatch(/[Kcs]/);
        });

        it("shows its side when standing left or right", () => {
            const right = idle("right");
            const left = idle("left");
            expect(right).not.toEqual(idle("down"));
            expect(left).toEqual(right.map((row) => [...row].reverse().join("")));
            expect(right.flat().join("")).toMatch(/[Kc]/);
        });

        it("keeps its face hidden when working headed up", () => {
            for (const step of [0, 1]) expect(codex.frame("work", step, "up").flat().join("")).not.toMatch(/[Kcs]/);
        });
    });
});

describe("resolveChibiFlavor", () => {
    it.each([
        ["opencode/deepseek-v4.1-flash-free", "deepseek"],
        ["openrouter/deepseek/deepseek-v4.1-flash", "deepseek"],
        ["DeepSeek-V4.1", "deepseek"],
        ["deepseek-r1-distill-gpt-oss", "deepseek"],
        ["anthropic/claude-opus-5-5", "claude"],
        ["openai/gpt-5.5", "codex"],
        ["opencode/codex-mini", "codex"],
        ["openai/o1", "codex"],
        ["o3-mini", "codex"],
        ["openai/o4-mini-high", "codex"],
        ["google/gemini-3-pro", "gemini"],
        ["moonshot/kimi-k2", "kimi"],
        ["acme/foo1-large", "opencode"],
        ["acme/o10", "opencode"],
        ["default", "opencode"],
        ["", "opencode"],
        [null, "opencode"],
        [undefined, "opencode"],
    ])("OpenCode running %s looks like %s", (model, look) => expect(resolveChibiFlavor("opencode", model)).toBe(look));

    it("goes by the model for any harness without a mascot of its own", () => {
        expect(resolveChibiFlavor("cursor", "claude-sonnet-5-5")).toBe("claude");
        expect(resolveChibiFlavor("cursor", "composer-2")).toBe("cursor");
        expect(resolveChibiFlavor(null, null)).toBe("other");
    });

    it("leaves harnesses with a mascot alone, except for DeepSeek", () => {
        for (const harness of ["claude", "codex", "agy", "gemini", "grok", "copilot", "qwen"]) {
            for (const model of [null, "claude-opus-5-5", "gpt-5.5", "gemini-3-pro"]) expect(resolveChibiFlavor(harness, model)).toBe(harness);
            expect(resolveChibiFlavor(harness, "deepseek-v4.1")).toBe("deepseek");
        }
    });
});
