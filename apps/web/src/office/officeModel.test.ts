import { describe, expect, it } from "vitest";

import { approachTile, blockedGrid, defaultLayout, DESK_KINDS, doorTile, findPath, FOOTPRINT, isDeskKind, seatsOf, standSpots, tileAt, WALL } from "./officeModel";

describe("officeModel", () => {
    const l = defaultLayout();
    const blocked = blockedGrid(l);
    const at = (c: number, r: number) => blocked[r * l.cols + c];

    it("has one seat per desk (behind it) and two per sofa, on the right furniture", () => {
        const seats = seatsOf(l);
        expect(seats.filter((s) => s.kind === "desk")).toHaveLength(6);
        expect(seats.filter((s) => s.kind === "rest")).toHaveLength(4);
        expect(seats.find((s) => s.kind === "desk")).toMatchObject({ project: null, layer: "behind" });
        expect(seats.find((s) => s.kind === "rest")).toMatchObject({ project: null, layer: "front" });
    });

    it("blocks walls and 2-wide desk footprints but not wall items", () => {
        expect(at(0, 5)).toBe(true);
        expect(at(3, 3)).toBe(true); // the 2-wide desk at (2,3) covers cols 2..3
        expect(at(4, 3)).toBe(false); // aisle to the right of the 2-wide desk
        expect(at(3, 5)).toBe(false); // in front of it
        expect(at(16, 4)).toBe(true); // sofa
        expect(tileAt(l, 12, 0)).toBe(WALL); // door hangs on the wall
    });

    it("approaches desk chairs from behind rather than crossing the desk", () => {
        const deskSeat = seatsOf(l).find((s) => s.kind === "desk")!;
        expect(approachTile(l, blocked, deskSeat)).toEqual({ col: 2, row: 2 });
    });

    it("walks around furniture to every seat from the door", () => {
        for (const seat of seatsOf(l)) {
            const path = findPath(l, blocked, doorTile(l), approachTile(l, blocked, seat));
            expect(path.length).toBeGreaterThan(0);
            for (const p of path.slice(0, -1)) expect(at(p.col, p.row)).toBe(false);
        }
    });

    it("returns no path when the goal is walled off", () => {
        expect(findPath(l, blocked, { col: 2, row: 12 }, { col: 30, row: 30 })).toEqual([]);
    });

    it("puts the door tile on the floor under the door", () => {
        expect(doorTile(l)).toEqual({ col: 12, row: 1 + 1 });
        expect(at(12, 2)).toBe(false);
    });

    it("stands seatless agents on free tiles of the right area", () => {
        const work = standSpots(l, blocked, "work");
        const rest = standSpots(l, blocked, "rest");
        expect(work.length).toBeGreaterThan(5);
        for (const s of work) expect(at(s.col, s.row)).toBe(false);
        expect(rest.every((s) => s.col >= 14)).toBe(true);
        expect(work[0]!.row).toBe(13); // back rows first
    });

    it("requires a chair before a desk provides a seat and reaches a 4-wide desk against a wall", () => {
        expect(DESK_KINDS).toHaveLength(11);
        for (const kind of DESK_KINDS) expect(isDeskKind(kind)).toBe(true);
        expect(isDeskKind("sofa")).toBe(false);
        expect(isDeskKind("door")).toBe(false);
        expect(FOOTPRINT.itDesk).toEqual({ w: 2, h: 2 });
        expect(FOOTPRINT.videoDesk).toEqual({ w: 4, h: 2 });
        expect(FOOTPRINT.analystDesk).toEqual({ w: 3, h: 2 });
        expect(FOOTPRINT.executiveDesk).toEqual({ w: 4, h: 2 });
        expect(FOOTPRINT.ceo_desk).toEqual({ w: 3, h: 2 });

        // bare desk (chair: null) provides no seat until a chair is attached
        const bare = {
            ...l,
            items: [...l.items.filter((i) => !isDeskKind(i.kind)), { id: "vid-1", kind: "videoDesk" as const, col: 4, row: 2, chair: null }],
        };
        expect(seatsOf(bare).filter((s) => s.kind === "desk")).toHaveLength(0);

        const withExec = {
            ...l,
            items: [...l.items.filter((i) => !isDeskKind(i.kind)), { id: "exec-1", kind: "executiveDesk" as const, col: 4, row: 2, chair: "throne" as const, project: "m1\u0000/app" }],
        };
        const b = blockedGrid(withExec);
        const seat = seatsOf(withExec).find((s) => s.itemId === "exec-1");
        expect(seat).toMatchObject({ kind: "desk", layer: "behind", project: "m1\u0000/app" });
        const approach = approachTile(withExec, b, seat!);
        expect(b[approach.row * withExec.cols + approach.col]).toBe(false);
        expect(findPath(withExec, b, doorTile(withExec), approach).length).toBeGreaterThan(0);
    });
});
