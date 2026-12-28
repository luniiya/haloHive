// What idle agents get up to: they grow hungry and thirsty, snack, drink, watch TV, play and work out on whatever
// furniture is in the room. Everything follows the clock and the agent's id, with no memory, so every screen (and a
// visitor on the public Hive) sees the same thing, and work interrupts it at once.

import { blockedGrid, couchPlaces, doorTile, isFloorTile, sizeOf, tileAt, walkPath, type Item, type ItemKind, type Layout, type Seat } from "./officeModel";

export type Act = "eat" | "drink" | "tv" | "ping" | "run" | "lift" | "arcade" | "window" | "toaster" | "water" | "fish" | "read" | "dance" | "hop" | "wander" | "chat" | "deliver" | "nap" | "sketch" | "repair" | "break";
/** What one agent is doing: where (a seat-like spot), and what it holds. */
export type Activity = { act: Act; itemId: string; seat: Seat; holding: "food" | "boba" | "coffee" | null; to?: string };
/** An agent at its desk, working or dozing, who may get something brought over. */
export type Worker = { id: string; seat: Seat };

/** What gets brought to a desk, and the machine it comes from. */
export const TREATS = [
    { need: "thirst", kind: "coffee", holding: "coffee" },
    { need: "thirst", kind: "espresso", holding: "coffee" },
    { need: "thirst", kind: "boba", holding: "boba" },
    { need: "hunger", kind: "fridge", holding: "food" },
] as const;
/** How long (ms) fetching it takes, and when the colleague who brought it leaves again. */
const FETCH_MS = 18_000;
const HANDED_OVER_MS = 10_000;

/** How long an agent sticks to one idea. */
export const SLOT_MS = 28_000;
/**
 * Each need comes round once per `period` and is seen to in the last `window` of it. `from` = how far into the window
 * the agent actually eats, drinks or falls asleep, which fills the bar at once.
 */
export const CYCLES = {
    hunger: { period: 30 * 60_000, window: 90_000, from: 40_000 },
    thirst: { period: 20 * 60_000, window: 75_000, from: 25_000 },
    fatigue: { period: 40 * 60_000, window: 3 * 60_000, from: 20_000 },
} as const;
type Need = keyof typeof CYCLES;
/** Nobody thinks about eating, drinking or sleeping until that bar is down to this much. */
export const LOW_BAR = 0.2;
/** A TV is only watched from a couch or cushion at most this many tiles away. */
export const TV_REACH = 6;

function hash(text: string): number {
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
    // spread the last characters over all bits, so "slot 1" and "slot 2" are unrelated
    h = Math.imul(h ^ (h >>> 15), 2246822519);
    return (h ^ (h >>> 13)) >>> 0;
}

/** How long (ms) an agent has been seeing to a need, or null while it can do without. */
export const into = (kind: Need, agentId: string, now: number): number | null => {
    const { period, window } = CYCLES[kind];
    const at = (now + ((hash(kind + agentId) % 1000) / 1000) * period) % period;
    return at >= period - window ? at - (period - window) : null;
};

/** Whether an agent is at the point of the cycle where it goes and does something about it. */
export const wants = (kind: Need, agentId: string, now: number): boolean => into(kind, agentId, now) !== null;

/** 0 (had its fill) to 1 (starving): builds up slowly to where the bar is low, runs on to empty, and is gone the moment the agent eats, drinks or sleeps. */
export const need = (kind: Need, agentId: string, now: number): number => {
    const { period, window, from } = CYCLES[kind];
    const t = into(kind, agentId, now);
    if (t !== null) return t < from ? 1 - LOW_BAR + (LOW_BAR * t) / from : 0;
    return ((1 - LOW_BAR) * ((now + ((hash(kind + agentId) % 1000) / 1000) * period) % period)) / (period - window);
};

/** What an agent at its desk is eating or drinking right now, if the room has where it comes from. */
export const atDesk = (l: Layout, agentId: string, now: number): Activity["holding"] => {
    const t = TREATS.find((o) => (into(o.need, agentId, now) ?? -1) >= CYCLES[o.need].from && l.items.some((i) => i.kind === o.kind));
    return t?.holding ?? null;
};

const centre = (it: Item) => {
    const s = sizeOf(it);
    return { x: it.col + s.w / 2, y: it.row + s.h / 2 };
};

const spot = (it: Item, n: number, x: number, y: number): Seat => ({ id: `act:${it.id}:${n}`, kind: "rest", itemId: it.id, x, y, layer: "front", project: null });

/** Where an agent stands (or sits) to use a piece of furniture. */
export function spotsOf(l: Layout, it: Item): Seat[] {
    const s = sizeOf(it);
    const below = it.row + s.h + 0.7;
    switch (it.kind) {
        case "rack":
        case "printer":
        case "fridge":
        case "vending":
        case "boba":
        case "coffee":
        case "espresso":
        case "arcade":
        case "toaster":
            return [spot(it, 0, it.col + 0.5, below)];
        case "snackTable":
            return [spot(it, 0, it.col + 0.5, below), spot(it, 1, it.col + 1.5, below)];
        case "table":
            // either side of it, then in front
            return [spot(it, 0, it.col - 0.4, it.row + 1.7), spot(it, 1, it.col + s.w + 0.4, it.row + 1.7), spot(it, 2, it.col + 1, below)];
        case "microwave":
            return [spot(it, 0, it.col + 0.5, below)];
        case "sofa":
            return couchPlaces(it).map((place, n) => ({ ...spot(it, n, place.x, place.y), layer: place.layer }));
        case "cushion":
            return [spot(it, 0, it.col + 0.5, it.row + 0.7)];
        case "pingpong":
            return [spot(it, 0, it.col - 0.4, it.row + 1.7), spot(it, 1, it.col + s.w + 0.4, it.row + 1.7)];
        case "treadmill":
            // up on the belt, with the front rail showing under their feet
            return [spot(it, 0, it.col + 0.9, it.row + 0.5)];
        case "weights":
            return [spot(it, 0, it.col + 1, below - 0.3)];
        case "tv": {
            // the seats that are close enough: couch places and cushions
            const from = centre(it);
            const near = (o: Item) => Math.hypot(centre(o).x - from.x, centre(o).y - from.y) <= TV_REACH;
            return l.items.filter((o) => (o.kind === "sofa" || o.kind === "cushion") && near(o)).flatMap((o) => spotsOf(l, o));
        }
        case "plant":
        case "tallPlant":
        case "aquarium":
        case "board":
        case "shelf":
        case "window":
            return [spot(it, 0, it.col + s.w / 2, below)];
        default:
            return [];
    }
}

const FUN: { kind: ItemKind; act: Act; players: number; holding?: Activity["holding"] }[] = [
    { kind: "rack", act: "repair", players: 1 },
    { kind: "printer", act: "repair", players: 1 },
    { kind: "board", act: "sketch", players: 1 },
    ...TREATS.map(({ kind, holding }) => ({ kind, holding, act: "break" as const, players: 1 })),
    { kind: "vending", act: "break", players: 1, holding: "food" },
    { kind: "tv", act: "tv", players: 1 },
    { kind: "pingpong", act: "ping", players: 2 },
    { kind: "treadmill", act: "run", players: 1 },
    { kind: "weights", act: "lift", players: 1 },
    { kind: "arcade", act: "arcade", players: 1 },
    { kind: "window", act: "window", players: 1 },
    { kind: "toaster", act: "toaster", players: 1 },
    { kind: "plant", act: "water", players: 1 },
    { kind: "tallPlant", act: "water", players: 1 },
    { kind: "aquarium", act: "fish", players: 1 },
    { kind: "shelf", act: "read", players: 1 },
];

/** Things that need nothing but a bit of floor. */
const ANTICS = ["dance", "hop", "wander", "chat"] as const;
export type Tile = { col: number; row: number };

/**
 * Who does what right now. `free` = agents with nothing to do; `taken` = ids of seats other agents are using.
 * `floor` = free floor tiles for the antics. Agents without an entry stay where they are (asleep at their desk, or on
 * the sofa).
 */
export function planActivities(l: Layout, free: readonly string[], now: number, taken: ReadonlySet<string> = new Set(), floor: readonly Tile[] = [], workers: readonly Worker[] = []): Map<string, Activity> {
    const out = new Map<string, Activity>();
    const used = new Set(taken);
    const itemsOf = (kind: ItemKind) => l.items.filter((i) => i.kind === kind);
    // a couch place is one seat whether you nap on it or watch TV from it
    const seatKey = (s: Seat) => s.id.replace(/^act:/, "");
    // a spot inside a wall, or behind one, is no spot
    const blocked = blockedGrid(l);
    const known = new Map<string, boolean>();
    const reachable = (s: Seat) => {
        const tile = { col: Math.floor(s.x), row: Math.floor(s.y) };
        const key = `${tile.col},${tile.row}`;
        if (!known.has(key)) known.set(key, isFloorTile(tileAt(l, tile.col, tile.row)) && walkPath(l, blocked, doorTile(l), tile).length > 0);
        return known.get(key)!;
    };
    const open = (it: Item) => spotsOf(l, it).filter((s) => !used.has(seatKey(s)) && reachable(s));
    const give = (id: string, act: Act, it: Item, seat: Seat, holding: Activity["holding"] = null) => {
        used.add(seatKey(seat));
        out.set(id, { act, itemId: it.id, seat, holding });
    };
    const ids = [...free].sort();
    const slotOf = (id: string) => Math.floor((now + (hash(id) % SLOT_MS)) / SLOT_MS);
    const first = (kinds: ItemKind[]) => kinds.flatMap(itemsOf).find((it) => open(it).length);

    // needs come first: water before food, food before sleep
    const tables: ItemKind[] = ["snackTable", "table"];
    for (const id of ids) {
        if (wants("thirst", id, now)) {
            const it = first(["boba", "coffee", "espresso"]);
            if (it) {
                // pour it, then sip it at a table if there is one
                const late = into("thirst", id, now)! >= CYCLES.thirst.from;
                const table = late ? first(tables) : undefined;
                const holding = it.kind === "boba" ? ("boba" as const) : ("coffee" as const);
                give(id, "drink", table ?? it, open(table ?? it)[0]!, late ? holding : null);
                continue;
            }
        }
        if (wants("hunger", id, now)) {
            const fridge = itemsOf("fridge")[0];
            if (fridge) {
                // take it out of the fridge, heat it up, sit down with it at a table
                const microwave = first(["microwave"]);
                const t = into("hunger", id, now)!;
                const step = t < CYCLES.hunger.from / 2 ? "fetch" : t < CYCLES.hunger.from && microwave ? "heat" : "eat";
                const table = step === "eat" ? first(tables) : undefined;
                const where = step === "heat" ? microwave! : (table ?? fridge);
                const seat = open(where)[0];
                // somebody is at the fridge: wait for the next beat
                if (seat) give(id, "eat", where, seat, step === "eat" ? "food" : null);
                if (seat) continue;
            }
            const vending = first(["vending"]);
            if (vending) {
                const ready = into("hunger", id, now)! >= CYCLES.hunger.from;
                const where = ready ? (first(tables) ?? vending) : vending;
                give(id, "eat", where, open(where)[0]!, ready ? "food" : null);
            }
        }
    }
    // then favours: whoever sits at a desk and is due a drink or food gets it from a colleague with nothing else to do
    for (const worker of [...workers].sort((a, b) => a.id.localeCompare(b.id))) {
        const treat = TREATS.find((t) => {
            const waited = into(t.need, worker.id, now);
            return waited !== null && waited < CYCLES[t.need].from + HANDED_OVER_MS && itemsOf(t.kind).length > 0;
        });
        if (!treat) continue;
        const machine = itemsOf(treat.kind)[0]!;
        const mate = ids.find((id) => !out.has(id));
        if (!mate) continue;
        const fetching = into(treat.need, worker.id, now)! < FETCH_MS;
        const beside = [-1.2, 1.2].map((dx): Seat => ({ id: `act:deliver:${worker.id}`, kind: "rest", itemId: "", x: worker.seat.x + dx, y: worker.seat.y, layer: "front", project: null })).find(reachable);
        const seat = fetching ? open(machine)[0] : beside;
        if (!seat) continue;
        used.add(seatKey(seat));
        out.set(mate, { act: "deliver", itemId: fetching ? machine.id : "", seat, holding: fetching ? null : treat.holding, to: worker.id });
    }

    for (const id of ids) {
        if (out.has(id) || !wants("fatigue", id, now)) continue;
        // a couch or a cushion, else a patch of floor
        const bed = first(["sofa", "cushion"]);
        if (bed) {
            give(id, "nap", bed, open(bed)[0]!);
            continue;
        }
        const tile = floor.find((t) => !used.has(`act:floor:${t.col},${t.row}`.replace(/^act:/, "")));
        if (!tile) continue;
        const seat: Seat = { id: `act:floor:${tile.col},${tile.row}`, kind: "rest", itemId: "", x: tile.col + 0.5, y: tile.row + 0.8, layer: "front", project: null };
        used.add(seatKey(seat));
        out.set(id, { act: "nap", itemId: "", seat, holding: null });
    }

    // then something silly, something fun, or a nap: one idea per slot
    const onFloor = (act: Act, n: number, side = 0): Seat | null => {
        for (let i = 0; i < floor.length; i++) {
            const tile = floor[(n + i) % floor.length]!;
            const seat: Seat = { id: `act:floor:${tile.col + side},${tile.row}`, kind: "rest", itemId: "", x: tile.col + side + 0.5, y: tile.row + 0.8, layer: "front", project: null };
            // a chat needs the tile beside it too
            const fits = floor.some((o) => o.col === tile.col + side && o.row === tile.row) && (act !== "chat" || floor.some((o) => o.col === tile.col + 1 && o.row === tile.row && !used.has(`floor:${o.col},${o.row}`)));
            if (fits && !used.has(seatKey(seat))) return seat;
        }
        return null;
    };
    for (const id of ids) {
        if (out.has(id)) continue;
        const slot = slotOf(id);
        const roll = hash(`${id}:${slot}`);
        if (roll % 100 < 12) continue; // naps
        const options = FUN.flatMap((f) => itemsOf(f.kind).map((it) => ({ ...f, it }))).filter((o) => open(o.it).length >= o.players);
        // furniture most of the time; otherwise (or with none) just goofing around
        if (!options.length || (floor.length > 0 && (roll >>> 4) % 100 < 22)) {
            const act = ANTICS[(roll >>> 8) % ANTICS.length]!;
            const mate = act === "chat" ? ids.find((other) => other !== id && !out.has(other)) : undefined;
            if (act === "chat" && !mate) continue;
            const here = onFloor(act, roll >>> 12);
            if (!here) continue;
            used.add(seatKey(here));
            out.set(id, { act, itemId: "", seat: here, holding: null });
            if (mate) {
                const beside: Seat = { ...here, id: `act:floor:${Math.floor(here.x) + 1},${Math.floor(here.y)}`, x: here.x + 1 };
                used.add(seatKey(beside));
                out.set(mate, { act, itemId: "", seat: beside, holding: null });
            }
            continue;
        }
        const choice = options[(roll >>> 8) % options.length]!;
        if (choice.players === 1) {
            give(id, choice.act, choice.it, open(choice.it)[(roll >>> 16) % open(choice.it).length]!, choice.holding);
            continue;
        }
        // two to play: take along the next one with nothing planned
        const mate = ids.find((other) => other !== id && !out.has(other));
        if (!mate) continue;
        const [a, b] = open(choice.it);
        give(id, choice.act, choice.it, a!);
        give(mate, choice.act, choice.it, b!);
    }
    return out;
}
