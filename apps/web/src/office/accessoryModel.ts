// The little something some agents wear: most are plain, so spotting a bow is a treat. An agent rolls once per session;
// from its card the owner can take it off or roll another. Pure; the art is in `accessoryArt.ts`.

import type { MessageKey } from "@/i18n";
import type { Bag, Bags } from "./inventoryModel";
import { hash, type Hat } from "./seasonModel";

export const ACCESSORIES = ["sprout", "star_clip", "round_glasses", "kawaii_bow", "cat_ears", "mini_halo"] as const;
export type Accessory = (typeof ACCESSORIES)[number];
/** What an agent has, and whether it was taken off. */
export type Worn = { id: Accessory; off: boolean };

/** Out of 100: how many agents wear anything at all. */
export const ACCESSORY_CHANCE = 28;
/** How often each one comes up among those. They add up to 100. */
export const ACCESSORY_WEIGHT: Record<Accessory, number> = { sprout: 31, star_clip: 28, round_glasses: 22, kawaii_bow: 9, cat_ears: 7, mini_halo: 3 };

export const ACCESSORY_LABEL: Record<Accessory, MessageKey> = {
    sprout: "accessorySprout",
    star_clip: "accessoryStarClip",
    round_glasses: "accessoryGlasses",
    kawaii_bow: "accessoryBow",
    cat_ears: "accessoryCatEars",
    mini_halo: "accessoryHalo",
};
export const ACCESSORY_EMOJI: Record<Accessory, string> = { sprout: "🌱", star_clip: "⭐", round_glasses: "👓", kawaii_bow: "🎀", cat_ears: "🐱", mini_halo: "😇" };

export const isAccessory = (v: unknown): v is Accessory => ACCESSORIES.includes(v as Accessory);

/** Picks by weight; `at` is 0 up to 1. */
function pick(from: readonly Accessory[], at: number): Accessory {
    let left = at * from.reduce((sum, id) => sum + ACCESSORY_WEIGHT[id], 0);
    return from.find((id) => (left -= ACCESSORY_WEIGHT[id]) < 0) ?? from[from.length - 1]!;
}

/** What a session (its bag's key) rolled, if anything. The same on every screen. */
export function rollAccessory(key: string): Accessory | null {
    if (hash(`accessory:${key}`) % 100 >= ACCESSORY_CHANCE) return null;
    return pick(ACCESSORIES, (hash(`which:${key}`) % 10_000) / 10_000);
}

/** What the agent with this bag has: the owner's pick, else its own roll. */
export function accessoryOf(key: string, bag?: Bag): Worn | null {
    if (bag?.accessory) return bag.accessory;
    const id = rollAccessory(key);
    return id && { id, off: false };
}

const change = (bags: Bags, key: string, to: (worn: Worn) => Worn, now: number): Bags => {
    const bag = bags[key];
    const worn = accessoryOf(key, bag);
    // a plain agent stays plain, or they would not be special
    return bag && worn ? { ...bags, [key]: { ...bag, accessory: to(worn), at: now } } : bags;
};

/** Takes it off, or puts it back on. */
export const toggleAccessory = (bags: Bags, key: string, now: number): Bags => change(bags, key, (worn) => ({ ...worn, off: !worn.off }), now);

/** Swaps it for another one, by the same rarities. `at` is a random number from 0 up to 1. */
export const rerollAccessory = (bags: Bags, key: string, at: number, now: number): Bags =>
    change(bags, key, (worn) => ({ id: pick(ACCESSORIES.filter((id) => id !== worn.id), at), off: false }), now);

/** Tolerant of junk (it comes from local storage). */
export function parseWorn(v: unknown): Worn | undefined {
    const { id, off } = (v ?? {}) as Partial<Record<keyof Worn, unknown>>;
    return isAccessory(id) ? { id, off: off === true } : undefined;
}

/**
 * One thing on the head at a time: an equipped crown goes before the accessory, and that before the season's hat.
 * Glasses are on the face and go with either, unless the hat covers the face too.
 */
export function outfit(accessory: Accessory | null, hat: Hat | null, crowned: boolean): { accessory: Accessory | null; hat: Hat | null } {
    if (crowned) return { accessory: accessory === "round_glasses" ? accessory : null, hat: "crown" };
    if (!accessory) return { accessory, hat };
    return { accessory, hat: accessory === "round_glasses" && hat !== "glasses" && hat !== "helmet" ? hat : null };
}

/** `?accessory=kawaii_bow` puts it on everyone on this screen, `?accessory=all` hands them all round, to look at them. */
export function previewAccessory(search: string): ((n: number) => Accessory) | null {
    const asked = new URLSearchParams(search).get("accessory");
    if (asked === "all") return (n) => ACCESSORIES[n % ACCESSORIES.length]!;
    return isAccessory(asked) ? () => asked : null;
}
