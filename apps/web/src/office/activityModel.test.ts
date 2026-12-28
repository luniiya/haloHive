import { describe, expect, it } from "vitest";

import { atDesk, CYCLES, into, LOW_BAR, need, planActivities, spotsOf, SLOT_MS, wants } from "./activityModel";
import { seatsOf, type Item, type ItemKind, type Layout } from "./officeModel";

const item = (kind: ItemKind, col: number, row = 1): Item => ({ id: `${kind}-${col}`, kind, col, row });
const room = (...items: Item[]): Layout => ({ cols: 40, rows: 12, tiles: Array(480).fill(2), items });
const ids = ["claude-1", "codex-1"];
/** Every few seconds over two hours. */
const moments = Array.from({ length: 1440 }, (_, i) => i * 5000);

describe("idle agents", () => {
    it("fetches a vending snack before eating it at a table", () => {
        const l = room(item("vending", 2), item("table", 6));
        const stops = new Set<string>();
        for (const now of moments) {
            const a = planActivities(l, ["hungry"], now).get("hungry");
            if (a?.act === "eat") stops.add(`${a.itemId}:${a.holding ?? "-"}`);
        }
        expect([...stops].sort()).toEqual(["table-6:food", "vending-2:-"]);
    });

    it("only watch TV with a couch or cushion close enough", () => {
        const tv = item("tv", 2);
        expect(spotsOf(room(tv, item("sofa", 30)), tv)).toEqual([]);
        expect(spotsOf(room(tv, item("sofa", 2, 4), item("cushion", 5, 3)), tv)).toHaveLength(3);
    });

    it("get thirsty and hungry over time, and go to the machine or the fridge then", () => {
        const l = room(item("boba", 2), item("fridge", 6));
        let drank = 0;
        let ate = 0;
        for (const now of moments)
            for (const [id, a] of planActivities(l, ids, now)) {
                if (a.act === "drink") (drank++, expect(wants("thirst", id, now)).toBe(true));
                if (a.act === "eat") (ate++, expect(wants("hunger", id, now)).toBe(true));
            }
        expect(drank).toBeGreaterThan(0);
        expect(ate).toBeGreaterThan(0);
    });

    it("fill the bar at once when they eat, drink or fall asleep", () => {
        for (const kind of ["thirst", "hunger", "fatigue"] as const) {
            let refills = 0;
            for (let now = 0; now < 7_200_000; now += 1000) {
                const [a, b] = [need(kind, "claude-1", now), need(kind, "claude-1", now + 1000)];
                if (a - b > 0.5) (refills++, expect(b).toBe(0), expect(into(kind, "claude-1", now + 1000)!).toBeGreaterThanOrEqual(CYCLES[kind].from));
                else expect(Math.abs(b - a)).toBeLessThan(0.02);
            }
            expect(refills).toBeGreaterThan(0);
        }
    });

    it("only see to a need once its bar is low", () => {
        for (const kind of ["thirst", "hunger", "fatigue"] as const)
            for (const now of moments) {
                const bar = 1 - need(kind, "claude-1", now);
                if (!wants(kind, "claude-1", now)) expect(bar).toBeGreaterThan(LOW_BAR - 0.001);
                else expect(bar === 1 || bar <= LOW_BAR + 0.001).toBe(true);
            }
    });

    it("play ping pong in pairs, never alone", () => {
        const l = room(item("pingpong", 5, 3));
        let games = 0;
        for (const now of moments) {
            const playing = [...planActivities(l, ids, now).values()].filter((a) => a.act === "ping");
            expect([0, 2]).toContain(playing.length);
            if (playing.length) (games++, expect(new Set(playing.map((a) => a.seat.id)).size).toBe(2));
            expect(planActivities(l, ["claude-1"], now).size).toBe(0);
        }
        expect(games).toBeGreaterThan(0);
    });

    it("show the same thing to everyone at the same moment, and nothing without furniture", () => {
        const l = room(item("arcade", 3), item("treadmill", 8));
        expect(planActivities(l, ids, SLOT_MS * 7)).toEqual(planActivities(l, [...ids].reverse(), SLOT_MS * 7));
        expect(planActivities(room(), ids, SLOT_MS).size).toBe(0);
    });

    it("use a couch's own two places whichever way it faces", () => {
        for (const rot of [0, 1, 2, 3]) {
            const sofa: Item = { id: "s", kind: "sofa", col: 4, row: 4, rot };
            const l = room(sofa);
            const at = (s: { x: number; y: number; layer: string }) => [s.x, s.y, s.layer];
            expect(spotsOf(l, sofa).map(at)).toEqual(seatsOf(l).filter((s) => s.kind === "rest").map(at));
        }
    });

    it("never put two on one place, and leave napped-on couch places alone", () => {
        const l = room(item("tv", 2), item("sofa", 2, 4));
        for (const now of moments) {
            const plan = planActivities(l, ids, now, new Set(["sofa-2:0"]));
            expect([...plan.values()].every((a) => a.seat.id === "act:sofa-2:1")).toBe(true);
            expect(plan.size).toBeLessThanOrEqual(1);
        }
    });

    it("goofs around on bare floor, chatting only in pairs side by side", () => {
        const floor = [{ col: 2, row: 5 }, { col: 3, row: 5 }, { col: 8, row: 5 }];
        const seen = new Set<string>();
        for (const now of moments) {
            const plan = [...planActivities(room(), ids, now, new Set(), floor).values()];
            plan.forEach((a) => seen.add(a.act));
            const chat = plan.filter((a) => a.act === "chat");
            expect([0, 2]).toContain(chat.length);
            if (chat.length) expect(Math.abs(chat[0]!.seat.x - chat[1]!.seat.x)).toBe(1);
            expect(new Set(plan.map((a) => a.seat.id)).size).toBe(plan.length);
        }
        expect([...seen].sort()).toEqual(["chat", "dance", "hop", "nap", "wander"]);
    });

    it("bring a colleague at its desk what it is due: fetch it, walk over, then leave it to eat", () => {
        const l = room(item("fridge", 2, 6));
        const worker = { id: "claude-9", seat: { id: "d:0", kind: "desk" as const, itemId: "d", x: 10, y: 3, layer: "behind" as const, project: null } };
        let fetched = 0;
        let brought = 0;
        for (const now of moments) {
            const a = planActivities(l, ["codex-1"], now, new Set(), [], [worker]).get("codex-1");
            if (a?.act !== "deliver") continue;
            expect(a.to).toBe("claude-9");
            expect(into("hunger", worker.id, now)).not.toBeNull();
            if (a.holding) (brought++, expect(a.seat.x).toBeCloseTo(8.8));
            else (fetched++, expect(a.itemId).toBe("fridge-2"));
        }
        expect(fetched).toBeGreaterThan(0);
        expect(brought).toBeGreaterThan(0);
        const eating = moments.filter((now) => atDesk(l, worker.id, now) === "food");
        expect(eating.length).toBeGreaterThan(0);
        expect(eating.every((now) => need("hunger", worker.id, now) === 0)).toBe(true);
        // nothing to eat it from: nothing appears
        expect(moments.every((now) => atDesk(room(), worker.id, now) === null)).toBe(true);
    });

    it("take food from the fridge, microwave it, then eat it at a table", () => {
        const l = room(item("fridge", 2), item("microwave", 6), item("table", 10, 3));
        const steps = new Set<string>();
        for (const now of moments) {
            const a = planActivities(l, ["claude-1"], now).get("claude-1");
            if (a?.act !== "eat") continue;
            steps.add(`${a.itemId}:${a.holding ?? "-"}`);
        }
        expect([...steps].sort()).toEqual(["fridge-2:-", "microwave-6:-", "table-10:food"]);
    });

    it("nap on a couch when tired, thirst coming first", () => {
        const l = room(item("sofa", 2, 4), item("coffee", 8, 6));
        let naps = 0;
        for (const now of moments) {
            const a = planActivities(l, ["claude-1"], now).get("claude-1");
            if (wants("thirst", "claude-1", now)) expect(a?.act).toBe("drink");
            else if (a?.act === "nap") (naps++, expect(wants("fatigue", "claude-1", now)).toBe(true));
        }
        expect(naps).toBeGreaterThan(0);
    });
});

it("rotates through kitchen stops, whiteboard and lounge with a fixed agent seed", () => {
    const kinds: ItemKind[] = ["espresso", "boba", "coffee", "fridge", "vending", "board", "shelf", "aquarium", "arcade", "treadmill"];
    const layout = room(...kinds.map((kind, i) => item(kind, 2 + i * 3)));
    const visits = new Set<string>();
    for (let slot = 0; slot < 100; slot++) {
        const activity = planActivities(layout, ["idle"], slot * SLOT_MS).get("idle");
        if (activity) visits.add(activity.itemId);
    }
    expect(visits).toEqual(new Set(layout.items.map((it) => it.id)));
});

it.each(["rack", "printer"] as const)("walks to the front of a %s for repairs", (kind) => {
    const machine = item(kind, 4);
    const layout = room(machine);
    const visit = moments.slice(0, 60).map((now) => planActivities(layout, ["a"], now).get("a")).find((a) => a?.act === "repair");
    expect(visit).toMatchObject({ itemId: machine.id, seat: { x: 4.5, y: 2.7 } });
});
