// What each agent has collected: one bag per session, so whoever picks a session up again gets its things back.
// Pure; `useInventory` keeps the bags in local storage.

import type { MessageKey } from "@/i18n";
import { parseWorn, type Worn } from "./accessoryModel";
import type { Activity } from "./activityModel";
import { lookOf, type Agent, type OfficeSession } from "./agentsModel";
import type { ItemKind } from "./officeModel";

/** Slot order in the card. */
export const COLLECTIBLES = ["espresso", "boba", "snack", "duck", "star", "floppy", "headphones", "succulent", "energy", "crown"] as const;
export type Collectible = (typeof COLLECTIBLES)[number];

export const COLLECTIBLE_LABEL: Record<Collectible, MessageKey> = {
    espresso: "collectEspresso",
    boba: "collectBoba",
    snack: "collectSnack",
    duck: "collectDuck",
    star: "collectStar",
    floppy: "collectFloppy",
    headphones: "collectHeadphones",
    succulent: "collectSucculent",
    energy: "collectEnergy",
    crown: "collectCrown",
};

/** `got` = when each trigger last gave something; `at` = when the bag last changed; `accessory` = set once the owner changed it. */
export type Bag = { counts: Partial<Record<Collectible, number>>; held: Collectible | null; got: Partial<Record<Trigger, number>>; at: number; accessory?: Worn };
/** By session id. */
export type Bags = Readonly<Record<string, Bag>>;
/** What gave the item: a finished turn, or a visit to wherever that item comes from. */
export type Trigger = "turn" | Collectible;
export type Owner = Pick<OfficeSession, "id" | "harness" | "look" | "pinned">;

export const MAX_COUNT = 99;
/** Bags kept in storage; the ones untouched for longest go first. */
export const MAX_BAGS = 200;
/** One visit is one item, however long it takes and however often the page reloads meanwhile. */
export const VISIT_COOLDOWN_MS = 5 * 60_000;
export const TURN_COOLDOWN_MS = 60_000;

const isCollectible = (v: unknown): v is Collectible => COLLECTIBLES.includes(v as Collectible);

/** The bag an agent uses: its session's, also while it rests after that session. */
export const bagKey = (agent: Pick<Agent, "id" | "sessionId" | "lastSessionId">): string => agent.sessionId ?? agent.lastSessionId ?? agent.id;

const STARTERS: Record<string, readonly Collectible[]> = {
    claude: ["espresso", "duck"],
    codex: ["floppy", "espresso"],
    agy: ["succulent", "duck"],
    grok: ["energy", "duck"],
    copilot: ["headphones", "espresso"],
    qwen: ["boba", "duck"],
    opencode: ["floppy", "energy"],
    deepseek: ["succulent", "boba"],
};
const PINNED_STARTERS: readonly Collectible[] = ["crown", "star"];

const plus = (counts: Bag["counts"], items: readonly Collectible[]): Bag["counts"] => {
    const out = { ...counts };
    for (const item of items) out[item] = Math.min(MAX_COUNT, (out[item] ?? 0) + 1);
    return out;
};

export const starterBag = (owner: Owner, now: number): Bag => ({ counts: plus({}, owner.pinned ? PINNED_STARTERS : (STARTERS[lookOf(owner)] ?? ["duck"])), held: null, got: {}, at: now });

/** Gives everyone in the office a bag, and a session that got pinned later its crown. Same object when nothing changed. */
export function ensureBags(bags: Bags, owners: readonly Owner[], now: number): Bags {
    const added: Record<string, Bag> = {};
    for (const owner of owners) {
        const bag = bags[owner.id];
        if (!bag) added[owner.id] = starterBag(owner, now);
        else if (owner.pinned && !bag.counts.crown) added[owner.id] = { ...bag, counts: plus(bag.counts, PINNED_STARTERS), at: now };
    }
    if (!Object.keys(added).length) return bags;
    const all = { ...bags, ...added };
    const here = new Set(owners.map((o) => o.id));
    const spare = Object.keys(all).filter((id) => !here.has(id)).sort((a, b) => all[a]!.at - all[b]!.at);
    for (const id of spare.slice(0, Math.max(0, Object.keys(all).length - MAX_BAGS))) delete all[id];
    return all;
}

const FROM: Partial<Record<ItemKind, Collectible>> = {
    coffee: "espresso",
    espresso: "espresso",
    boba: "boba",
    fridge: "snack",
    microwave: "snack",
    toaster: "snack",
    vending: "energy",
    treadmill: "energy",
    weights: "energy",
    tv: "headphones",
    sofa: "headphones",
    cushion: "headphones",
    aquarium: "duck",
    pingpong: "star",
    arcade: "star",
    board: "floppy",
    plant: "succulent",
    tallPlant: "succulent",
    window: "succulent",
};

/** What an agent picks up where it is. Somebody fetching for a colleague hands it over instead. */
export const visitItem = (act: Activity["act"], kind: ItemKind | undefined): Collectible | null => (act === "deliver" || !kind ? null : (FROM[kind] ?? null));

const SERVED: Record<NonNullable<Activity["holding"]>, Collectible> = { coffee: "espresso", boba: "boba", food: "snack" };
/** What an agent at its desk keeps from a treat brought over. */
export const servedItem = (holding: Activity["holding"]): Collectible | null => (holding ? SERVED[holding] : null);

const TURN_ITEMS = ["floppy", "duck", "star"] as const;
/** A finished turn gives whichever of the work items the bag has least of. */
export const turnItem = (bag: Bag): Collectible => TURN_ITEMS.reduce((least, item) => ((bag.counts[item] ?? 0) < (bag.counts[least] ?? 0) ? item : least));

/** Sessions that were working before and have now finished, rather than stopped to ask something or ended. */
export const finishedTurns = (wasWorking: ReadonlySet<string>, sessions: readonly OfficeSession[]): string[] =>
    sessions.filter((s) => wasWorking.has(s.id) && s.busy && !s.working && !s.needsYou).map((s) => s.id);

/** Adds one, unless this trigger gave something a moment ago or the slot is full. Same object when nothing changed. */
export function pickUp(bags: Bags, key: string, item: Collectible, trigger: Trigger, now: number): Bags {
    const bag = bags[key];
    if (!bag || (bag.counts[item] ?? 0) >= MAX_COUNT) return bags;
    const since = now - (bag.got[trigger] ?? -Infinity);
    // a clock set back must not lock the trigger
    if (since >= 0 && since < (trigger === "turn" ? TURN_COOLDOWN_MS : VISIT_COOLDOWN_MS)) return bags;
    return { ...bags, [key]: { ...bag, counts: plus(bag.counts, [item]), got: { ...bag.got, [trigger]: now }, at: now } };
}

/** Equips an item, or puts it away when it is the one in hand. */
export function toggleHeld(bags: Bags, key: string, item: Collectible, now: number): Bags {
    const bag = bags[key];
    if (!bag?.counts[item]) return bags;
    return { ...bags, [key]: { ...bag, held: bag.held === item ? null : item, at: now } };
}

const record = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const isTime = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** Tolerant of junk (it comes from local storage). */
export function parseBags(raw: string | null): Bags {
    let saved: Record<string, unknown>;
    try {
        saved = record(JSON.parse(raw ?? "{}"));
    } catch {
        return {};
    }
    const out: Record<string, Bag> = {};
    for (const [id, value] of Object.entries(saved)) {
        const v = record(value);
        const counts: Bag["counts"] = {};
        for (const [item, n] of Object.entries(record(v.counts))) if (isCollectible(item) && isTime(n) && n >= 1) counts[item] = Math.min(MAX_COUNT, Math.floor(n));
        if (!Object.keys(counts).length) continue;
        const got: Bag["got"] = {};
        for (const [trigger, at] of Object.entries(record(v.got))) if ((trigger === "turn" || isCollectible(trigger)) && isTime(at)) got[trigger] = at;
        const accessory = parseWorn(v.accessory);
        out[id] = { counts, held: isCollectible(v.held) && counts[v.held] ? v.held : null, got, at: isTime(v.at) ? v.at : 0, ...(accessory && { accessory }) };
    }
    return out;
}
