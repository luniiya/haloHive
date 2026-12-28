import { describe, expect, it } from "vitest";
import { ACCESSORIES, ACCESSORY_WEIGHT, accessoryOf, outfit, parseWorn, previewAccessory, rerollAccessory, rollAccessory, toggleAccessory, type Accessory } from "./accessoryModel";
import { parseBags, type Bags } from "./inventoryModel";

const keys = Array.from({ length: 10_000 }, (_, i) => `session-${i}`);
const rolls = keys.map(rollAccessory);
const share = (id: Accessory) => rolls.filter((r) => r === id).length / keys.length;
const bags: Bags = Object.fromEntries(keys.slice(0, 100).map((k) => [k, { counts: { duck: 1 }, held: null, got: {}, at: 0 }]));
const lucky = keys.find((k) => rollAccessory(k) && bags[k])!;
const plain = keys.find((k) => !rollAccessory(k))!;

describe("rolling an accessory", () => {
    it("leaves most agents plain", () => {
        const worn = rolls.filter(Boolean).length / keys.length;
        expect(worn).toBeGreaterThan(0.25);
        expect(worn).toBeLessThan(0.31);
    });

    it("gives the same session the same thing every time", () => {
        expect(keys.map(rollAccessory)).toEqual(rolls);
    });

    it("hands out all six, the rare ones rarely", () => {
        expect(Object.values(ACCESSORY_WEIGHT).reduce((a, b) => a + b)).toBe(100);
        for (const id of ACCESSORIES) expect(share(id), id).toBeGreaterThan(0);
        for (const rare of ["kawaii_bow", "cat_ears"] as const) {
            expect(share(rare)).toBeLessThan(0.04);
            for (const common of ["sprout", "star_clip", "round_glasses"] as const) expect(share(rare)).toBeLessThan(share(common));
        }
        expect(share("mini_halo")).toBeLessThan(share("cat_ears"));
    });
});

describe("changing it from the card", () => {
    it("takes it off and puts the same one back on", () => {
        const id = rollAccessory(lucky);
        const off = toggleAccessory(bags, lucky, 5);
        expect(accessoryOf(lucky, off[lucky])).toEqual({ id, off: true });
        expect(off[lucky]).toMatchObject({ counts: { duck: 1 }, at: 5 });
        expect(accessoryOf(lucky, toggleAccessory(off, lucky, 6)[lucky])).toEqual({ id, off: false });
    });

    it("rolls a different one, and puts it on", () => {
        const before = accessoryOf(lucky, bags[lucky])!.id;
        for (const at of [0, 0.5, 0.999999]) {
            const next = accessoryOf(lucky, rerollAccessory(toggleAccessory(bags, lucky, 1), lucky, at, 2)[lucky])!;
            expect(next.off).toBe(false);
            expect(next.id).not.toBe(before);
        }
    });

    it("does nothing for a plain agent or one without a bag", () => {
        const all = { ...bags, [plain]: bags[lucky]! };
        expect(accessoryOf(plain, all[plain])).toBeNull();
        expect(rerollAccessory(all, plain, 0.5, 1)).toBe(all);
        expect(toggleAccessory(all, plain, 1)).toBe(all);
        expect(toggleAccessory({}, lucky, 1)).toEqual({});
    });

    it("survives storage, and junk in it", () => {
        const changed = toggleAccessory(bags, lucky, 5);
        expect(parseBags(JSON.stringify(changed))).toEqual(changed);
        expect(parseWorn({ id: "kawaii_bow", off: "yes" })).toEqual({ id: "kawaii_bow", off: false });
        for (const junk of [null, 7, "x", {}, { id: "tophat" }]) expect(parseWorn(junk)).toBeUndefined();
    });
});

describe("what goes on the head", () => {
    it("is the crown before an accessory, and that before the season's hat", () => {
        expect(outfit("kawaii_bow", "santa", true)).toEqual({ accessory: null, hat: "crown" });
        expect(outfit("kawaii_bow", "santa", false)).toEqual({ accessory: "kawaii_bow", hat: null });
        expect(outfit(null, "santa", false)).toEqual({ accessory: null, hat: "santa" });
        expect(outfit(null, null, false)).toEqual({ accessory: null, hat: null });
    });

    it("lets glasses go with a hat, unless it covers the face", () => {
        expect(outfit("round_glasses", null, true)).toEqual({ accessory: "round_glasses", hat: "crown" });
        expect(outfit("round_glasses", "santa", false)).toEqual({ accessory: "round_glasses", hat: "santa" });
        expect(outfit("round_glasses", "helmet", false)).toEqual({ accessory: "round_glasses", hat: null });
    });
});

it("can be previewed from the address", () => {
    expect(previewAccessory("?accessory=mini_halo")!(3)).toBe("mini_halo");
    const all = previewAccessory("?accessory=all")!;
    expect(ACCESSORIES.map((_, i) => all(i))).toEqual([...ACCESSORIES]);
    expect(previewAccessory("?accessory=tophat")).toBeNull();
    expect(previewAccessory("")).toBeNull();
});
