import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Item } from "../officeModel";
import type { Sprite } from "../paint";
import type { ItemSprite, StyleKit } from "../styles/types";
import { dressKit, type Dress } from "./dressKit";

const sprite = (tag: string, w = 16, h = 16): Sprite => ({ img: { tag } as unknown as HTMLCanvasElement, w, h });
const tagOf = (s: Sprite | null | undefined) => (s?.img as unknown as { tag?: string } | undefined)?.tag;
const base: StyleKit = {
    floor: (kind) => sprite(`floor-${kind}`),
    wall: (_mask, below) => sprite("wall", 16, below ? 32 : 16),
    glassWall: () => ({ ...sprite("glass", 16, 32), holes: [] }),
    item: (it) => ({ ...sprite(it.kind, 32, 32), ...(it.chair ? { back: sprite(`base-${it.chair}`, 24, 24) } : {}) }),
    chair: (kind) => sprite(`base-${kind}`, 24, 24),
};
const dress = (d: Partial<Dress>) => dressKit(base, { scheme: "light", palette: {}, sprites: {}, catalog: [], ...d });
const item = (kind: Item["kind"], more: Partial<Item> = {}): Item => ({ id: "1", kind, col: 0, row: 0, ...more });

/** Just enough canvas to see what was drawn and which color the rows got. */
const inked: number[][] = [];
beforeEach(() => {
    inked.length = 0;
    vi.stubGlobal("document", {
        createElement: () => {
            const c = {
                width: 0,
                height: 0,
                tag: "drawn",
                getContext: () => ({
                    drawImage: () => undefined,
                    getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4).fill(255) }),
                    putImageData: ({ data }: { data: Uint8ClampedArray }) => inked.push([...data]),
                }),
            };
            return c;
        },
    });
});
afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe("dressing a kit", () => {
    it("is the base kit itself when a pack changes nothing", async () => {
        expect(await dress({})).toBe(base);
    });

    it("swaps the sprites a pack has and keeps the base's for the rest", async () => {
        const k = await dress({ sprites: { "item:sofa": () => sprite("mine"), "item:sofa@1": () => sprite("mine-turned") } });
        expect(tagOf(k.item(item("sofa")))).toBe("mine");
        expect(tagOf(k.item(item("sofa", { rot: 1 })))).toBe("mine-turned");
        expect(tagOf(k.item(item("plant")))).toBe("plant");
        expect(tagOf(k.floor(2, 0, 0))).toBe("floor-2");
        expect(tagOf(k.wall(0, true))).toBe("wall");
        expect(k.character?.("claude", "idle", 0)).toBeNull();
    });

    it("keeps the base's art when a renderer passes, throws or its image won't load", async () => {
        const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
        vi.stubGlobal("Image", class {
            onerror?: () => void;
            decode = () => Promise.reject(new Error("bad"));
            set src(_: string) {
                queueMicrotask(() => this.onerror?.());
            }
        });
        const k = await dress({
            sprites: {
                "item:sofa": () => null,
                "item:plant": () => {
                    throw new Error("oops");
                },
                "item:bin": "data:image/png;base64,AAAA",
            },
        });
        for (const kind of ["sofa", "plant", "bin"] as const) expect(tagOf(k.item(item(kind)))).toBe(kind);
        expect(warn).toHaveBeenCalledTimes(2);
    });

    it("tells a renderer what it draws", async () => {
        const seen = vi.fn(() => null);
        const k = await dress({ scheme: "dark", palette: { ink: "#111111" }, sprites: { "item:sofa": seen, "character:claude": seen } });
        const sofa = item("sofa");
        k.item(sofa);
        k.character!("claude", "work", 9);
        expect(seen).toHaveBeenNthCalledWith(1, expect.objectContaining({ key: "item:sofa", scheme: "dark", item: sofa, palette: { ink: "#111111" }, base: expect.objectContaining({ w: 32 }) }));
        expect(seen).toHaveBeenNthCalledWith(2, expect.objectContaining({ key: "character:claude", harness: "claude", pose: "work", tick: 1, base: null }));
    });

    it("draws an agent by pose first, then by name", async () => {
        const k = await dress({ sprites: { "character:claude": () => sprite("any"), "character:claude@sleep": () => sprite("asleep") } });
        expect(tagOf(k.character!("claude", "sleep", 0))).toBe("asleep");
        expect(tagOf(k.character!("claude", "walk", 0))).toBe("any");
        expect(k.character!("codex", "walk", 0)).toBeNull();
    });

    it("draws extra furniture as itself, and as its plain kind where the pack is not in use", async () => {
        const catalog = [{ skin: "p/crystal", name: "Crystal", like: "plant" as const, sprite: () => sprite("crystal") }];
        const k = await dress({ catalog });
        expect(tagOf(k.item(item("plant", { skin: "p/crystal" })))).toBe("crystal");
        expect(tagOf(k.item(item("plant")))).toBe("plant");
        expect(tagOf(k.item(item("plant", { skin: "other/crystal" })))).toBe("plant");
        // a pack built on this one passes the base's extras through
        const top = await dressKit(k, { scheme: "light", palette: {}, sprites: { "item:bin": () => sprite("bin2") }, catalog: [] });
        expect(tagOf(top.item(item("plant")))).toBe("plant");
        expect(tagOf(top.item(item("plant", { skin: "p/crystal" })))).toBe("crystal");
    });

    it("puts a pack's chair behind its desks", async () => {
        const k = await dress({ sprites: { "chair:mesh": () => sprite("my-mesh", 24, 24) } });
        const back = (it: Item) => tagOf((k.item(it) as ItemSprite).back);
        expect(back(item("desk", { chair: "mesh" }))).toBe("my-mesh");
        expect(tagOf(k.chair("mesh"))).toBe("my-mesh");
        expect(tagOf(k.chair("swivel"))).toBe("base-swivel");
        expect(back(item("desk", { chair: "swivel" }))).toBe("base-swivel");
    });

    it("re-inks cap, wall and trim, and only the floors the palette names", async () => {
        const k = await dress({ palette: { wall: "#112233", wallCap: "#445566", trim: "#778899", floor: "#abcdef" } });
        k.wall(0, true);
        const row = (y: number) => inked[0]!.slice(y * 16 * 4, y * 16 * 4 + 3);
        expect([row(0), row(10), row(31)]).toEqual([[0x44, 0x55, 0x66], [0x11, 0x22, 0x33], [0x77, 0x88, 0x99]]);
        expect(tagOf(k.floor(2, 0, 0))).toBe("drawn");
        expect(tagOf(k.floor(3, 0, 0))).toBe("floor-3");
        expect(k.glassWall(0, true).holes).toEqual([]);
    });
});
