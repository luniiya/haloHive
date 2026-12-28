import { describe, expect, it } from "vitest";

import type { Agent } from "./agentsModel";
import { BEAT_MS, beatOf, goalsAt, replay, walk, type Scene } from "./lifeModel";
import { blockedGrid, defaultLayout, seatsOf } from "./officeModel";
import { retarget } from "./walkModel";

const base = defaultLayout();
const layout = { ...base, items: [...base.items, { id: "f", kind: "fridge" as const, col: 2, row: 10 }, { id: "p", kind: "pingpong" as const, col: 7, row: 10 }] };
const agents: Agent[] = ["claude-1", "codex-1", "agy-1"].map((id) => ({ id, harness: id.split("-")[0]!, sessionId: null, lastSessionId: null, seatId: null, lastWorkedAt: 0 }));
const scene: Scene = { layout, blocked: blockedGrid(layout), seats: seatsOf(layout), agents, sessions: [] };

describe("two screens of one Hive", () => {
    it("a screen opened late matches one that stayed open", () => {
        const start = beatOf(1_800_000_000_000);
        // the early screen: opens, then follows every beat for two minutes
        let walkers = replay(scene, start).walkers;
        for (let beat = start + BEAT_MS; beat <= start + 30 * BEAT_MS; beat += BEAT_MS) {
            walkers = walk(retarget(layout, scene.blocked, walkers, agents, goalsAt(scene, beat).goals, false), BEAT_MS / 1000);
            const late = replay(scene, beat + BEAT_MS);
            const where = (list: typeof walkers) => Object.fromEntries(list.map((w) => [w.id, [Math.round(w.x), Math.round(w.y)]]));
            const live = walk(retarget(layout, scene.blocked, walkers, agents, goalsAt(scene, beat + BEAT_MS).goals, false), 0);
            expect(where(late.walkers)).toEqual(where(live));
        }
    });

    it("does not depend on the order the agents are listed in for what they do", () => {
        const now = beatOf(1_800_000_123_000);
        const reversed = { ...scene, agents: [...agents].reverse() };
        expect(goalsAt(reversed, now).plan).toEqual(goalsAt(scene, now).plan);
    });
});

describe("an open session", () => {
    it("keeps its agent at the desk between turns, however long", () => {
        const desk = scene.seats.find((s) => s.kind === "desk")!;
        const seated = [{ ...agents[0]!, sessionId: "s1", seatId: desk.id }, ...agents.slice(1)];
        const sessions = [{ id: "s1", harness: "claude", project: null, busy: true, working: false, needsYou: false, title: "" }];
        for (let i = 0; i < 100; i++) {
            const { goals, plan } = goalsAt({ ...scene, agents: seated, sessions }, beatOf(1_800_000_000_000) + i * BEAT_MS);
            expect(plan.has(seated[0]!.id)).toBe(false);
            expect(goals.get(seated[0]!.id)).toEqual({ kind: "seat", seat: desk });
        }
    });
});

it("lets a resting agent borrow a desk until a session claims it", () => {
    const desk = scene.seats.find((s) => s.kind === "desk" && !s.vip)!;
    const empty = { ...layout, items: [] };
    const idle = agents[0]!;
    const quiet = { ...scene, layout: empty, seats: [desk], agents: [idle] };
    const beat = Array.from({ length: 60 }, (_, i) => i * BEAT_MS).find((t) => !goalsAt(quiet, t).plan.has(idle.id))!;
    const goal = { kind: "seat", seat: desk };
    expect(goalsAt(quiet, beat).goals.get(idle.id)).toEqual(goal);
    const worker = { ...agents[1]!, sessionId: "active", seatId: desk.id };
    const { goals } = goalsAt({ ...quiet, agents: [idle, worker] }, beat);
    expect(goals.get(worker.id)).toEqual(goal);
    expect(goals.get(idle.id)).not.toEqual(goal);
});
