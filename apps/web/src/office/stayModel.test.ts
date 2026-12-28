import { describe, expect, it } from "vitest";

import { en } from "@/i18n/en";
import { assignAgents, type OfficeSession } from "./agentsModel";
import { blockedGrid, defaultLayout, seatsOf } from "./officeModel";
import { stayOf, stayText, type Stay } from "./stayModel";
import { goalsFor, retarget, step } from "./walkModel";

const l = defaultLayout();
const seats = seatsOf(l);
const blocked = blockedGrid(l);
const sess = (id: string, over: Partial<OfficeSession> = {}): OfficeSession => ({ id, harness: "claude", project: null, busy: true, working: false, needsYou: false, title: id, ...over });
const text = (s: Stay) => stayText(s, (k) => en[k]);

describe("stayOf", () => {
    it("has no countdown while the session is open", () => {
        const s = sess("a");
        const [a] = assignAgents([], [s], seats, 0);
        expect(stayOf(a!, s, [a!], seats, undefined)).toEqual({ kind: "open" });
        expect(stayOf(a!, { ...s, working: true }, [a!], seats, undefined)).toEqual({ kind: "active" });
        expect(stayOf(a!, { ...s, needsYou: true }, [a!], seats, undefined)).toEqual({ kind: "active" });
    });

    it("says how many must come to rest before it leaves, just as the office decides it", () => {
        let agents = assignAgents([], [sess("first")], seats, 0);
        agents = assignAgents(agents, [], seats, 1);
        const id = agents[0]!.id;
        const { more } = stayOf(agents[0]!, undefined, agents, seats, undefined) as Extract<Stay, { kind: "resting" }>;
        for (let left = more; left > 0; left--) {
            const me = agents.find((a) => a.id === id)!;
            expect(stayOf(me, undefined, agents, seats, undefined)).toEqual({ kind: "resting", more: left });
            // another one arrives (a harness of its own, so no rester is woken for it) and is done
            const other = sess(`s${left}`, { harness: `other${left}` });
            agents = assignAgents(assignAgents(agents, [other], seats, 100 - left), [], seats, 100 - left);
        }
        expect(agents.some((a) => a.id === id)).toBe(false);
    });

    it("counts the walk to the door down to the moment it is out", () => {
        const agents = assignAgents([], [sess("a")], seats, 0);
        const placed = retarget(l, blocked, [], agents, goalsFor(l, blocked, agents, seats), true);
        let [w] = retarget(l, blocked, placed, [], new Map(), false);
        const total = stayOf(agents[0]!, undefined, [], seats, w) as Extract<Stay, { kind: "leaving" }>;
        expect(total.ms).toBeGreaterThan(1000);
        let ms = 0;
        for (; !w!.gone; ms += 50) w = step(w!, 0.05);
        expect(Math.abs(ms - total.ms)).toBeLessThanOrEqual(100);
    });
});

describe("stayText", () => {
    it("reads", () => {
        expect(text({ kind: "active" })).toBe("Staying while active");
        expect(text({ kind: "resting", more: 3 })).toBe("Heads out once 3 more come to rest");
        expect(text({ kind: "resting", more: 1 })).toBe("Next to head out, once another comes to rest");
        expect(text({ kind: "leaving", ms: 862_000 })).toBe("Leaves in 14m 22s");
        expect(text({ kind: "leaving", ms: 44_100 })).toBe("Leaves in 45s");
        expect(text({ kind: "leaving", ms: 900 })).toBe("Leaving now…");
    });
});
