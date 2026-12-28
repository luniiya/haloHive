// Moving agents around: where each one should be, and one step of walking there. Pure, so it can be tested.

import type { Agent } from "./agentsModel";
import type { Facing } from "./chibis";
import { approachTile, clearLine, doorFloorPoint, doorTile, elevatorCabPoint, entryDoor, standSpots, walkPath, type Layout, type Seat } from "./officeModel";

type Pt = { x: number; y: number };

/** Where an agent wants to end up: a seat, a standing spot, or the door (leaving). */
export type Goal = { kind: "seat"; seat: Seat } | { kind: "stand"; x: number; y: number } | { kind: "leave" };

export type Walker = {
    id: string;
    harness: string;
    /** See `Agent.look`; still worn on the way out. */
    look?: string;
    /** Feet position in tile units. */
    x: number;
    y: number;
    /** Tile centers still to walk through. */
    path: Pt[];
    goal: Goal;
    /** Seated (or standing still) at the goal. */
    arrived: boolean;
    /** Walked out of the door: remove it. */
    gone: boolean;
    /** The way it last walked. */
    facing: Facing;
    /** Seconds left to pause before walking (e.g. inside an opening elevator). */
    wait?: number;
    /** Seconds to remain visible inside a closing elevator after stepping in, before `gone`. */
    exitHold?: number;
    /** Stepped inside the elevator cab and waiting for doors to close before disappearing. */
    closing?: boolean;
};

export const WALK_SPEED = 3; // tiles per second
export const ELEVATOR_ENTER_DELAY = 0.32; // seconds to wait inside cab while doors open
export const ELEVATOR_EXIT_HOLD = 0.36; // seconds to stand inside cab while doors close
export const ELEVATOR_DOOR_SPEED = 2.8; // full open/close in ~0.36s

const center = (t: { col: number; row: number }): Pt => ({ x: t.col + 0.5, y: t.row + 0.5 });
const same = (a: Goal, b: Goal) =>
    a.kind === b.kind && (a.kind !== "seat" || (b.kind === "seat" && a.seat.id === b.seat.id)) && (a.kind !== "stand" || (b.kind === "stand" && a.x === b.x && a.y === b.y));

/** Goals for the current agents. Seatless workers stand in the desk area, seatless resters in the rest area. */
export function goalsFor(l: Layout, blocked: readonly boolean[], agents: readonly Agent[], seats: readonly Seat[]): Map<string, Goal> {
    const byId = new Map(seats.map((s) => [s.id, s]));
    const spots = { work: standSpots(l, blocked, "work"), rest: standSpots(l, blocked, "rest") };
    const used = { work: 0, rest: 0 };
    const out = new Map<string, Goal>();
    for (const a of agents) {
        const seat = a.seatId ? byId.get(a.seatId) : undefined;
        if (seat) {
            out.set(a.id, { kind: "seat", seat });
            continue;
        }
        const area = a.sessionId ? "work" : "rest";
        const spot = spots[area][used[area]++ % Math.max(1, spots[area].length)] ?? doorTile(l);
        out.set(a.id, { kind: "stand", ...center(spot) });
    }
    return out;
}

/** The walk to a goal from where a walker stands now (tile centers). `leaving` = the desk chair it is getting out of,
 *  which it does the way it got in: round the back. */
function route(l: Layout, blocked: readonly boolean[], from: Pt, goal: Goal, leaving?: Seat): Pt[] {
    const out = leaving ? approachTile(l, blocked, leaving) : null;
    const start = out ?? { col: Math.floor(from.x), row: Math.floor(from.y) };
    const end = goal.kind === "seat" ? approachTile(l, blocked, goal.seat) : goal.kind === "stand" ? { col: Math.floor(goal.x), row: Math.floor(goal.y) } : doorTile(l);
    const tiles = walkPath(l, blocked, start, end);
    const pts = (tiles.length ? tiles : [end]).map(center);
    // skip the middle of the tile it is already on, unless going straight to the next one would clip a wall
    if (!out && pts.length > 1 && clearLine(l, from, pts[1]!)) pts.shift();
    if (goal.kind === "seat") pts.push({ x: goal.seat.x, y: goal.seat.y });
    if (goal.kind === "leave") {
        const door = entryDoor(l);
        if (door?.kind === "elevator") {
            pts.push(doorFloorPoint(l), elevatorCabPoint(door));
        }
    }
    return pts;
}

const chairOf = (w: Walker) => (w.arrived && w.goal.kind === "seat" && w.goal.seat.layer === "behind" ? w.goal.seat : undefined);

/** Updates the walker list to new goals: new agents come in at the door (or elevator), removed ones walk out. */
export function retarget(l: Layout, blocked: readonly boolean[], walkers: readonly Walker[], agents: readonly Agent[], goals: ReadonlyMap<string, Goal>, firstLoad: boolean): Walker[] {
    const out: Walker[] = [];
    const known = new Map(walkers.map((w) => [w.id, w]));
    const door = entryDoor(l);
    const viaElevator = door?.kind === "elevator";
    for (const a of agents) {
        const goal = goals.get(a.id)!;
        const w = known.get(a.id);
        if (!w) {
            // on first load everyone is already in place; later arrivals come in through the entry door/elevator
            if (firstLoad) {
                out.push({ id: a.id, harness: a.harness, look: a.look, ...placeAt(goal), path: [], goal, arrived: true, gone: false, facing: "down" });
            } else if (viaElevator && door) {
                const cab = elevatorCabPoint(door);
                const threshold = doorFloorPoint(l);
                out.push({
                    id: a.id,
                    harness: a.harness,
                    look: a.look,
                    ...cab,
                    path: [threshold, ...route(l, blocked, threshold, goal)],
                    goal,
                    arrived: false,
                    gone: false,
                    facing: "down",
                    wait: ELEVATOR_ENTER_DELAY,
                });
            } else {
                const start = center(doorTile(l));
                out.push({ id: a.id, harness: a.harness, look: a.look, ...start, path: route(l, blocked, start, goal), goal, arrived: false, gone: false, facing: "down" });
            }
            continue;
        }
        out.push(same(w.goal, goal) ? (w.look === a.look ? w : { ...w, look: a.look }) : { ...w, look: a.look, goal, path: route(l, blocked, w, goal, chairOf(w)), arrived: false, closing: false });
    }
    for (const w of walkers) {
        if (!goals.has(w.id) && !w.gone) {
            out.push(
                w.goal.kind === "leave"
                    ? w
                    : {
                          ...w,
                          goal: { kind: "leave" },
                          path: route(l, blocked, w, { kind: "leave" }, chairOf(w)),
                          arrived: false,
                          ...(viaElevator ? { exitHold: ELEVATOR_EXIT_HOLD } : {}),
                      },
            );
        }
    }
    return out;
}

const placeAt = (g: Goal): Pt => (g.kind === "seat" ? { x: g.seat.x, y: g.seat.y } : g.kind === "stand" ? { x: g.x, y: g.y } : { x: 0, y: 0 });

/** Moves a walker along its path for `dt` seconds. */
export function step(w: Walker, dt: number): Walker {
    if (w.arrived || w.gone) return w;
    if (w.closing) {
        const left = (w.exitHold ?? 0) - dt;
        return left <= 0 ? { ...w, exitHold: 0, gone: true } : { ...w, exitHold: left };
    }
    if ((w.wait ?? 0) > 0) {
        const left = Math.max(0, (w.wait ?? 0) - dt);
        return { ...w, wait: left };
    }
    let { x, y, facing } = w;
    let budget = WALK_SPEED * dt;
    const path = [...w.path];
    while (budget > 0 && path.length) {
        const to = path[0]!;
        const dx = to.x - x;
        const dy = to.y - y;
        const dist = Math.hypot(dx, dy);
        if (dist) facing = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? "left" : "right") : dy < 0 ? "up" : "down";
        if (dist <= budget) {
            x = to.x;
            y = to.y;
            budget -= dist;
            path.shift();
        } else {
            x += (dx / dist) * budget;
            y += (dy / dist) * budget;
            budget = 0;
        }
    }
    const done = path.length === 0;
    if (done && w.goal.kind === "leave" && (w.exitHold ?? 0) > 0) {
        return { ...w, x, y, path, facing, closing: true };
    }
    return { ...w, x, y, path, facing, arrived: done && w.goal.kind !== "leave", gone: done && w.goal.kind === "leave" };
}

/** How long (seconds) until a walker is where it is going; for one that leaves: until it is out of the door. */
export function secondsToGo(w: Walker): number {
    if (w.arrived || w.gone) return 0;
    if (w.closing) return w.exitHold ?? 0;
    let dist = 0;
    let at: Pt = w;
    for (const to of w.path) {
        dist += Math.hypot(to.x - at.x, to.y - at.y);
        at = to;
    }
    return (w.wait ?? 0) + dist / WALK_SPEED + (w.goal.kind === "leave" ? (w.exitHold ?? 0) : 0);
}

/** True when the entry elevator's doors should be open (an agent is emerging from or stepping into it). */
export function shouldElevatorOpen(l: Layout, walkers: readonly Walker[]): boolean {
    const door = entryDoor(l);
    if (!door || door.kind !== "elevator") return false;
    const { x: ex, y: ey } = doorFloorPoint(l);
    return walkers.some((w) => {
        if (w.gone || w.closing) return false;
        if ((w.wait ?? 0) > 0) return true;
        const d = Math.hypot(w.x - ex, w.y - ey);
        if (w.goal.kind === "leave") return d <= 1.6;
        return !w.arrived && d <= 1.25;
    });
}

/** Smoothly slides the elevator doors toward open (1) or closed (0). */
export function stepElevatorOpen(current: number, open: boolean, dt: number): number {
    const target = open ? 1 : 0;
    if (current === target) return current;
    const delta = ELEVATOR_DOOR_SPEED * dt;
    return open ? Math.min(1, current + delta) : Math.max(0, current - delta);
}

/** Walkers after `seconds` away (the Hive was off screen): those still walking get on as if it had stayed open. */
export function advance(walkers: readonly Walker[], seconds: number): Walker[] {
    let out = [...walkers];
    // a pause (elevator wait, closing doors) ends a step early, so give it a few goes; catching up a bit fast is fine
    for (let i = 0; i < 3 && seconds > 0; i++) out = out.map((w) => step(w, seconds)).filter((w) => !w.gone);
    return out;
}
