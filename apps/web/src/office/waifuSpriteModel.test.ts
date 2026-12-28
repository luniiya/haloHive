import { beforeEach, expect, it, vi } from "vitest";

import { chibiFor } from "./chibis";
import { tuckIn } from "./cozySleep";
import deepseek from "./deepseekA2.json";
import { chibiSpriteMap } from "./paint";
import { waifuFamily } from "./waifuModel";
import sprites from "./waifuSprites.json";

beforeEach(() => {
    vi.stubGlobal("document", {
        createElement() {
            const context = { fillRect() {}, scale() {}, drawImage() {}, transform() {} };
            return { getContext: () => context };
        },
    });
    return () => vi.unstubAllGlobals();
});

it.each(Object.entries({ ...sprites, deepseek }))("paints %s at half scale in the room and portrait", (key, art) => {
    const chibi = chibiFor(`waifu:${key}`);
    const family = waifuFamily(key, "opencode-45");
    expect(chibiFor(`waifu:${family}`)).toBe(chibi);
    if (!["gpt", "claude", "gemini"].includes(key)) expect(chibiFor(key)).toBe(chibi);
    expect(chibi.palette).toEqual(art.palette);
    const detail = chibi.detail!;
    expect(detail("idle", 0)).toEqual(art.rows);
    expect(detail("idle", 7)).not.toEqual(art.rows);
    expect(detail("sleep", 0)).not.toEqual(art.rows);
    expect(detail("walk", 0)).not.toEqual(detail("walk", 1));
    expect(detail("walk", 1, "left")).toEqual(detail("walk", 1, "right").map((row) => [...row].reverse().join("")));

    const inks = new Set<string>();
    for (const pose of ["idle", "walk", "work", "sleep"] as const) {
        for (const facing of ["left", "right", "up", "down"] as const) {
            for (let step = 0; step < 8; step++) {
                const grid = detail(pose, step, facing);
                expect(grid.length === 34 && grid.every((row) => row.length === 32)).toBe(true);
                for (const ink of grid.join("")) inks.add(ink);
            }
        }
        const sprite = chibiSpriteMap(chibi, pose, 0);
        expect(sprite).toMatchObject({ w: 16, h: 17, img: { width: 32, height: 34 } });
        expect(sprite.img.getContext("2d")!.imageSmoothingEnabled).toBe(false);
        if (pose === "sleep") {
            const bed = tuckIn(sprite, "right", chibi.chin, 32, 0, 0);
            expect(bed.img.width).toBe(bed.w * 2);
        }
    }
    inks.delete(".");
    for (const ink of inks) expect(chibi.palette[ink]).toMatch(/^#[0-9a-f]{6}$/i);
});
