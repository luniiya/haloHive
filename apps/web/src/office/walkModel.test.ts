import { describe, expect, it } from "vitest";

import type { Agent } from "./agentsModel";
import { placeItem, removeItem, setEntryDoor } from "./editorModel";
import { blockedGrid, defaultLayout, doorTile, elevatorCabPoint, seatsOf } from "./officeModel";
import { advance, goalsFor, retarget, secondsToGo, shouldElevatorOpen, step, stepElevatorOpen, type Walker } from "./walkModel";

describe("walkModel", () => {
    const l = defaultLayout();
    const blocked = blockedGrid(l);
    const seats = seatsOf(l);
    const desk = seats.find((s) => s.kind === "desk")!;
    const agent = (id: string, seatId: string | null, sessionId: string | null = "s"): Agent => ({ id, harness: "claude", sessionId, lastSessionId: sessionId, seatId, lastWorkedAt: 0 });
    const run = (w: Walker) => {
        for (let i = 0; i < 400 && !w.arrived && !w.gone; i++) w = step(w, 0.05);
        return w;
    };

    it("places everyone at once on first load", () => {
        const agents = [agent("a", desk.id)];
        const [w] = retarget(l, blocked, [], agents, goalsFor(l, blocked, agents, seats), true);
        expect(w).toMatchObject({ x: desk.x, y: desk.y, arrived: true });
    });

    it("changes looks on the spot when the model does, and wears the last one out of the door", () => {
        const dressed = (look?: string) => [{ ...agent("a", desk.id), ...(look ? { look } : {}) }];
        const update = (from: readonly Walker[], agents: Agent[], first = false) => retarget(l, blocked, from, agents, goalsFor(l, blocked, agents, seats), first);
        const placed = update([], dressed(), true);
        const [whale] = update(placed, dressed("deepseek"));
        expect(whale).toMatchObject({ look: "deepseek", x: desk.x, y: desk.y, arrived: true });
        expect(update([whale!], dressed("deepseek"))[0]).toBe(whale);
        expect(retarget(l, blocked, [whale!], [], new Map(), false)[0]).toMatchObject({ look: "deepseek", goal: { kind: "leave" } });
    });

    it("walks a newcomer from the door to its desk", () => {
        const agents = [agent("a", desk.id)];
        const [w] = retarget(l, blocked, [], agents, goalsFor(l, blocked, agents, seats), false);
        expect(w!.y).toBe(doorTile(l).row + 0.5);
        const done = run(w!);
        expect(done).toMatchObject({ x: desk.x, y: desk.y, arrived: true });
    });

    it("walks a removed agent out of the door and drops it", () => {
        const agents = [agent("a", desk.id)];
        const placed = retarget(l, blocked, [], agents, goalsFor(l, blocked, agents, seats), true);
        const [leaving] = retarget(l, blocked, placed, [], new Map(), false);
        expect(leaving!.goal.kind).toBe("leave");
        expect(run(leaving!).gone).toBe(true);
    });

    it("stands seatless workers in the desk area and seatless resters in the rest area", () => {
        const goals = goalsFor(l, blocked, [agent("w", null), agent("r", null, null)], seats);
        const w = goals.get("w")!;
        const r = goals.get("r")!;
        expect(w.kind === "stand" && w.x < 14).toBe(true);
        expect(r.kind === "stand" && r.x > 15).toBe(true);
    });

    it("opens the entry elevator, spawns newcomers inside the cab, and closes doors after they leave", () => {
        // replace the whiteboard at cols 10..11 with a 2x2 elevator and make it the entry door
        let withElev = removeItem(l, l.items.find((i) => i.kind === "board")!.id);
        withElev = placeItem(withElev, "elevator", 10, 0);
        const elev = withElev.items.find((i) => i.kind === "elevator")!;
        withElev = setEntryDoor(withElev, elev.id);
        const elevBlocked = blockedGrid(withElev);
        const elevSeats = seatsOf(withElev);
        const elevDesk = elevSeats.find((s) => s.kind === "desk")!;

        const agents = [agent("a", elevDesk.id)];
        const [arriving] = retarget(withElev, elevBlocked, [], agents, goalsFor(withElev, elevBlocked, agents, elevSeats), false);
        const cab = elevatorCabPoint(elev);
        expect(arriving!.x).toBe(cab.x);
        expect(arriving!.y).toBe(cab.y);
        expect(shouldElevatorOpen(withElev, [arriving!])).toBe(true);
        expect(stepElevatorOpen(0, true, 0.2)).toBeGreaterThan(0.4);

        const seated = run(arriving!);
        expect(seated).toMatchObject({ x: elevDesk.x, y: elevDesk.y, arrived: true });
        expect(shouldElevatorOpen(withElev, [seated])).toBe(false);

        // leaving walks into the cab, holds briefly while doors close, then vanishes
        const [leaving] = retarget(withElev, elevBlocked, [seated], [], new Map(), false);
        let cur = leaving!;
        let sawClosing = false;
        for (let i = 0; i < 400 && !cur.gone; i++) {
            cur = step(cur, 0.05);
            if (cur.closing) {
                sawClosing = true;
                expect(shouldElevatorOpen(withElev, [cur])).toBe(false);
            }
        }
        expect(sawClosing).toBe(true);
        expect(cur.gone).toBe(true);
    });
});

describe("facing", () => {
    it.each([
        ["right", 2, 0.5],
        ["left", -2, -0.5],
        ["down", 0.5, 2],
        ["up", 0, -2],
    ] as const)("turns %s along the longer way of the walk and stays turned", (facing, dx, dy) => {
        const to = { x: 5 + dx, y: 5 + dy };
        const w: Walker = { id: "a", harness: "codex", x: 5, y: 5, path: [to], goal: { kind: "stand", ...to }, arrived: false, gone: false, facing: facing === "down" ? "up" : "down" };
        const walking = step(w, 0.1);
        expect(walking).toMatchObject({ facing, arrived: false });
        expect(step(walking, 10)).toMatchObject({ facing, arrived: true });
    });
});

describe("advance", () => {
    it("catches walkers up on the time the Hive was away and drops the ones that left", () => {
        const w: Walker = { id: "a", harness: "claude", x: 1.5, y: 1.5, path: [{ x: 4.5, y: 1.5 }], goal: { kind: "stand", x: 4.5, y: 1.5 }, arrived: false, gone: false, facing: "down", wait: 0.3 };
        const gone: Walker = { ...w, id: "b", goal: { kind: "leave" } };
        expect(advance([w, gone], 10)).toEqual([{ ...w, x: 4.5, path: [], arrived: true, facing: "right", wait: 0 }]);
        expect(advance([w], 0)).toEqual([w]);
    });
});

describe("secondsToGo", () => {
    const w: Walker = { id: "a", harness: "claude", x: 1, y: 1, path: [{ x: 4, y: 1 }, { x: 4, y: 7 }], goal: { kind: "leave" }, arrived: false, gone: false, facing: "down", exitHold: 0.36 };
    it("adds up the walk, the waits and the closing doors", () => {
        expect(secondsToGo(w)).toBeCloseTo(3.36);
        expect(secondsToGo({ ...w, wait: 0.3 })).toBeCloseTo(3.66);
        expect(secondsToGo({ ...w, path: [], closing: true, exitHold: 0.1 })).toBe(0.1);
        expect(secondsToGo({ ...w, gone: true })).toBe(0);
    });
});
