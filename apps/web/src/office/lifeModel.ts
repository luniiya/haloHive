// Everything on screen follows from the layout, the agents, their sessions and the wall clock, so two screens of the
// same Hive match: decisions change on shared beats, and a screen that opens late replays the last beats.

import { planActivities, type Activity } from "./activityModel";
import type { Agent, OfficeSession } from "./agentsModel";
import { standSpots, type Layout, type Seat } from "./officeModel";
import { goalsFor, retarget, step, type Goal, type Walker } from "./walkModel";

/** Idle agents change their minds only at multiples of this since the epoch. */
export const BEAT_MS = 4000;
/** Beats replayed when a screen opens: longer than any walk across an office. */
const REPLAY_BEATS = 6;
/** Walking is stepped in these, live or replayed. */
const STEP_S = 0.05;

export const beatOf = (now: number) => Math.floor(now / BEAT_MS) * BEAT_MS;

export type Scene = { layout: Layout; blocked: readonly boolean[]; seats: readonly Seat[]; agents: readonly Agent[]; sessions: readonly OfficeSession[] };

/** Where everybody wants to be on the beat starting at `beat`, and what the idle ones are up to. */
export function goalsAt({ layout, blocked, seats, agents }: Scene, beat: number): { goals: Map<string, Goal>; plan: Map<string, Activity> } {
    const goals = goalsFor(layout, blocked, agents, seats);
    // only agents without a session roam: one whose session is still open stays at its desk (asleep when the next turn is long in coming)
    const idle = new Set(agents.filter((a) => !a.sessionId).map((a) => a.id));
    // couch places somebody with a session holds stay theirs
    const held = new Set(agents.filter((a) => !idle.has(a.id) && a.seatId).map((a) => a.seatId!));
    const floor = [...standSpots(layout, [...blocked], "work"), ...standSpots(layout, [...blocked], "rest")];
    const desks = new Map(seats.filter((s) => s.kind === "desk").map((s) => [s.id, s]));
    // whoever sits at a desk, busy or asleep there, can be brought something
    const atDesk = agents.flatMap((a) => {
        const seat = a.sessionId && a.seatId ? desks.get(a.seatId) : undefined;
        return seat ? [{ id: a.id, seat }] : [];
    });
    const plan = planActivities(layout, [...idle], beat, held, floor, atDesk);
    const wanted = new Set([...plan.values()].map((a) => a.seat.id.replace(/^act:/, "")));
    for (const [id, activity] of plan) goals.set(id, { kind: "seat", seat: activity.seat });
    // Between outings, rest at a free desk. A returning session always has first claim.
    const available = [...desks.values()].filter((seat) => !seat.vip && !held.has(seat.id));
    for (const id of [...idle].sort()) {
        if (plan.has(id)) continue;
        const seat = available.shift();
        if (seat) goals.set(id, { kind: "seat", seat });
    }
    // a napper whose couch place a TV watcher took stands beside it instead
    for (const a of agents) {
        const goal = goals.get(a.id);
        if (!plan.has(a.id) && goal?.kind === "seat" && goal.seat.kind === "rest" && wanted.has(goal.seat.id)) goals.set(a.id, { kind: "stand", x: goal.seat.x, y: goal.seat.y + 1 });
    }
    return { goals, plan };
}

/** Walks everybody on by `seconds`. */
export function walk(walkers: readonly Walker[], seconds: number): Walker[] {
    let out = [...walkers];
    for (let left = seconds; left > 1e-9; left -= STEP_S) out = out.map((w) => step(w, Math.min(STEP_S, left))).filter((w) => !w.gone);
    return out;
}

/** The walkers as a screen that had been open all along would have them at `now`. */
export function replay(scene: Scene, now: number): { walkers: Walker[]; plan: Map<string, Activity> } {
    const first = beatOf(now) - REPLAY_BEATS * BEAT_MS;
    let walkers: Walker[] = [];
    let plan = new Map<string, Activity>();
    for (let beat = first; beat <= now; beat += BEAT_MS) {
        const at = goalsAt(scene, beat);
        plan = at.plan;
        walkers = retarget(scene.layout, scene.blocked, walkers, scene.agents, at.goals, beat === first);
        walkers = walk(walkers, Math.min(BEAT_MS, now - beat) / 1000);
    }
    return { walkers, plan };
}
