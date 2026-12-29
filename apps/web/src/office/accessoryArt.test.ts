import { getAccessory } from "chibi-agents";
import { describe, expect, it } from "vitest";
import { accessoryPixels, inBed, outlinedHead, riseOver, seenHead, type Pixel } from "./accessoryArt";
import { ACCESSORIES } from "./accessoryModel";
import { chibiFor, type Facing, type Pose } from "./chibis";
import { bedFor } from "./cozySleep";

const LOOKS = ["claude", "codex", "gemini", "grok", "copilot", "qwen", "opencode", "deepseek", "other", "waifu:codex", "waifu:gemini", "waifu:claude", "glm", "meta", "kimi", "minimax"];
const VIEWS: [Pose, Facing][] = [["idle", "down"], ["work", "down"], ["sleep", "down"], ["walk", "down"], ["walk", "up"], ["walk", "left"], ["walk", "right"]];
const see = (look: string, pose: Pose = "idle", facing: Facing = "down", step = 0) => {
    const chibi = chibiFor(look);
    const frame = chibi.frame(pose, step, facing);
    return { frame, seen: seenHead(chibi, frame, pose, facing) };
};
const xs = (px: readonly Pixel[]) => px.map((p) => p.x);

describe("accessories", () => {
    it("are painted in their chibi-agents colors", () => {
        const { seen } = see("waifu:claude");
        for (const id of ACCESSORIES) {
            const { palette, brightPalette } = getAccessory(id);
            const inks = new Set([...Object.values(palette), ...Object.values(brightPalette ?? {})]);
            for (const brightRims of [false, true]) for (const p of accessoryPixels(id, { ...seen, brightRims }, 0)) expect(inks, id).toContain(p.color);
        }
        expect(accessoryPixels("round_glasses", { ...seen, brightRims: true }, 0)[0]!.color).toBe(getAccessory("round_glasses").brightPalette!["#"]);
    });

    it("touch the head of every agent from every side, and only the halo floats", () => {
        for (const look of LOOKS)
            for (const [pose, facing] of VIEWS)
                for (const step of [0, 1, 2, 3])
                    for (const id of ACCESSORIES) {
                        const { frame, seen } = see(look, pose, facing, step);
                        const px = accessoryPixels(id, seen, 0);
                        const label = `${id} on ${look}, ${pose} ${facing} ${step}`;
                        if (id === "round_glasses" && seen.from === "back") {
                            expect(px, label).toEqual([]);
                            continue;
                        }
                        const solid = (x: number, y: number) => y >= seen.top && (frame[y]?.[x] ?? ".") !== ".";
                        expect(px.some((p) => solid(p.x, p.y) || solid(p.x, p.y + 1)), label).toBe(id !== "mini_halo");
                        expect(Math.min(...xs(px)), label).toBeGreaterThanOrEqual(-3);
                        expect(Math.max(...xs(px)), label).toBeLessThan(seen.w + 4);
                    }
    });

    it("bob along with a walk", () => {
        const [stride, pass] = [0, 1].map((step) => see("codex", "walk", "right", step).seen);
        expect(stride!.top - pass!.top).toBe(1);
        const y = (s: typeof stride) => Math.min(...accessoryPixels("kawaii_bow", s!, 0).map((p) => p.y));
        expect(y(stride) - y(pass)).toBe(1);
    });

    it("turn with an agent that turns", () => {
        const [right, left] = (["right", "left"] as const).map((f) => accessoryPixels("round_glasses", see("opencode", "walk", f).seen, 0));
        expect(xs(left!)).toEqual(xs(right!).map((x) => 15 - x));
        const bow = (f: Facing) => accessoryPixels("kawaii_bow", see("deepseek", "walk", f).seen, 0);
        // pinned on its left: seen from behind on the other side, and without the blushing cheeks
        expect(Math.min(...xs(bow("down")))).toBeGreaterThan(0);
        expect(Math.min(...xs(bow("up")))).toBeLessThan(0);
        expect(bow("up").length).toBe(bow("down").length - 4);
    });

    it("place the sprout on DeepSeek-chan’s cowlick", () => {
        const { seen } = see("deepseek", "work");
        expect(seen.top).toBe(0);
        const sprout = accessoryPixels("sprout", seen, 0);
        const foot = sprout.reduce((a, b) => (b.y > a.y ? b : a));
        expect(foot.x).toBe(7);
        expect(foot.y).toBe(-1);
    });

    it("lean with a head on its pillow, mirrored on the other end of the couch", () => {
        const { frame, seen } = see("claude", "sleep");
        const px = accessoryPixels("cat_ears", seen, 0);
        const w = frame[0]!.length;
        const bed = bedFor("left", w, 6, 32, 0);
        const left = inBed(px, bed, "left", w);
        const right = inBed(px, bed, "right", w);
        expect(xs(right)).toEqual(xs(left).map((x) => bed.w - 1 - x));
        // the ear by the armrest sinks deeper than the other
        const tip = (from: number, to: number) => Math.min(...left.filter((p) => p.x >= from && p.x < to).map((p) => p.y));
        expect(tip(0, 10)).toBeGreaterThan(tip(10, 32));
        const up = inBed(px, bedFor("up", w, 6, 30, 0), "up", w);
        expect(up.map((p) => p.y)).toEqual(px.map((p) => p.y + 2));
    });

    it("fit a pack's own art by its outline", () => {
        const seen = outlinedHead(["............", "............", "..########..", "..########..", "..########..", "..########..", "...##..##..."]);
        expect(seen).toMatchObject({ top: 2, w: 12, head: { ears: [[2, 1], [9, 1]] } });
        for (const id of ACCESSORIES) expect(accessoryPixels(id, seen, 0).length, id).toBeGreaterThan(8);
    });

    it("know how far they stick out over an agent", () => {
        expect(riseOver([{ x: 0, y: -3, color: "" }, { x: 0, y: 5, color: "" }], 0)).toBe(3);
        expect(riseOver([{ x: 0, y: 5, color: "" }], 0)).toBe(0);
        expect(riseOver([], 0)).toBe(0);
    });
});
