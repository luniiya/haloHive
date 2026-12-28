import { describe, expect, it } from "vitest";

import { BREATH_MS, breathAt, idleSince, isAsleep, SLEEP_AFTER_MS } from "./sleepModel";

const now = 1_800_000_000_000;
const atDesk = { sessionId: "s", lastWorkedAt: now };
const resting = { sessionId: null, lastWorkedAt: now };
const quiet = (ms: number) => ({ working: false, needsYou: false, quietSince: now - ms });

describe("falling asleep", () => {
    it("takes five minutes", () => expect(SLEEP_AFTER_MS).toBe(300_000));

    it("happens at the desk once the open session has been quiet that long", () => {
        expect(isAsleep(atDesk, quiet(0), now)).toBe(false);
        expect(isAsleep(atDesk, quiet(SLEEP_AFTER_MS - 1), now)).toBe(false);
        expect(isAsleep(atDesk, quiet(SLEEP_AFTER_MS), now)).toBe(true);
    });

    it("happens to a resting agent that long after its last work", () => {
        expect(isAsleep({ ...resting, lastWorkedAt: now - SLEEP_AFTER_MS + 1 }, undefined, now)).toBe(false);
        expect(isAsleep({ ...resting, lastWorkedAt: now - SLEEP_AFTER_MS }, undefined, now)).toBe(true);
    });

    it("never happens while working or waiting for the user, however long it takes", () => {
        const old = quiet(10 * SLEEP_AFTER_MS);
        expect(idleSince(atDesk, { ...old, working: true })).toBeNull();
        expect(isAsleep(atDesk, { ...old, working: true }, now)).toBe(false);
        expect(isAsleep(atDesk, { ...old, needsYou: true }, now)).toBe(false);
    });

    it("is assumed for an idle session that does not say since when (a visitor's view)", () => {
        expect(isAsleep(atDesk, { working: false, needsYou: false }, now)).toBe(true);
    });
});

it("breathes slowly in and out, each sleeper in its own rhythm", () => {
    expect([0, BREATH_MS / 2 - 1, BREATH_MS / 2, BREATH_MS - 1, BREATH_MS].map((t) => breathAt(t))).toEqual([1, 1, 0, 0, 1]);
    expect(breathAt(0, BREATH_MS / 2)).toBe(0);
});
