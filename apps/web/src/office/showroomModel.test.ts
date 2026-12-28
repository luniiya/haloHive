import { describe, expect, it } from "vitest";
import { fits, ITEM_KINDS } from "./editorModel";
import { CHAIR_KINDS } from "./officeModel";
import { flightEnds } from "./messageFlightModel";
import { DEMO_FLIGHT_MS, showroomLive, showroomScene } from "./showroomModel";

const { layout, sessions } = showroomScene();

describe("test room", () => {
    it("holds every kind of furniture and every chair", () => {
        expect(ITEM_KINDS.filter((kind) => !layout.items.some((it) => it.kind === kind))).toEqual([]);
        expect(CHAIR_KINDS.filter((chair) => !layout.items.some((it) => it.chair === chair))).toEqual([]);
    });

    it("places everything where the editor would allow it", () => {
        expect(layout.items.filter((it) => !fits(layout, it.kind, it.col, it.row, it.id, it.rot)).map((it) => it.id)).toEqual([]);
    });
});

describe("made-up traffic", () => {
    it("always goes from one working agent to another, or to the door", () => {
        const working = new Map(sessions.filter((s) => s.working).map((s) => [s.id, { x: 0, y: 0 }]));
        const seen = new Set<string>();
        for (let n = 1; n < 60; n++) {
            const live = showroomLive(sessions, n * DEMO_FLIGHT_MS + 500);
            for (const f of live.flights) {
                seen.add(f.kind);
                expect(f.from).not.toBe(f.to);
                expect(flightEnds(f, working, { x: 1, y: 1 })?.met).toBe(f.kind !== "spawn");
            }
            expect(live.flights.at(-1)!.at).toBe(n * DEMO_FLIGHT_MS);
        }
        expect([...seen].sort()).toEqual(["inspect", "message", "spawn"]);
    });

    it("gives every working agent a badge", () => {
        expect(Object.keys(showroomLive(sessions, 1e9).activity)).toHaveLength(sessions.filter((s) => s.working).length);
    });
});
