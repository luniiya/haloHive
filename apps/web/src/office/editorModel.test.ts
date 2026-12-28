import { describe, expect, it } from "vitest";

import { canRemoveItem, escapeStep, fits, itemAt, itemAtPoint, lineTiles, MAX_SPAN, MIN_SIZE, moveItem, paintTile, parseLayout, placeItem, problemsOf, reframe, removeItem, rotateItem, rowAt, setCounterFinish, setDeskChair, setDeskProject, setEntryDoor } from "./editorModel";
import { sizeOf, blockedGrid, FOOTPRINT, layerOf, chairOf, defaultLayout, entryDoor, FLOOR_REST, FLOOR_WORK, GLASS_WALL, seatsOf, tileAt, VOID, WALL, wallRises, type ItemKind, type Layout } from "./officeModel";

const l = defaultLayout();
const desk = l.items.find((i) => i.kind === "desk")!; // at (2, 3)
const door = l.items.find((i) => i.kind === "door")!; // at (12, 0)

describe("placing furniture", () => {
    it("places one vending machine in new kitchens and preserves older layouts", () => {
        const machines = l.items.filter((i) => i.kind === "vending");
        expect(machines).toHaveLength(1);
        const { col, row, id } = machines[0]!;
        expect(fits(l, "vending", col, row, id)).toBe(true);
        const old = removeItem(l, id);
        expect(parseLayout(old)).toEqual(old);
    });
    it("puts floor items on free floor and wall items on the wall", () => {
        expect(fits(l, "plant", 5, 12)).toBe(true);
        expect(fits(l, "plant", 0, 5)).toBe(false); // wall
        expect(fits(l, "plant", 3, 4)).toBe(false); // on the desk
        expect(fits(l, "clock", 3, 0)).toBe(false); // over the window
        expect(fits(l, "clock", 14, 0)).toBe(true);
        expect(fits(l, "painting", 4, 5)).toBe(false); // not on a wall
    });
    it("adds an item with a fresh id, or does nothing when it doesn't fit", () => {
        const next = placeItem(l, "desk", 5, 11);
        expect(next.items).toHaveLength(l.items.length + 1);
        expect(new Set(next.items.map((i) => i.id)).size).toBe(next.items.length);
        expect(placeItem(l, "desk", 2, 3)).toBe(l);
    });
    it("allows placing multiple doors and 2x2 elevators on walls with floor below", () => {
        const withDoor = placeItem(l, "door", 9, 0);
        expect(withDoor.items.filter((i) => i.kind === "door")).toHaveLength(2);
        expect(placeItem(l, "door", 0, 5)).toBe(l); // no floor below

        // 2x2 elevator needs 2 wall columns + 2 floor tiles below
        const cleared = removeItem(l, l.items.find((i) => i.kind === "board")!.id); // frees cols 10..11 row 0..1
        expect(fits(cleared, "elevator", 10, 0)).toBe(true);
        const withElev = placeItem(cleared, "elevator", 10, 0);
        const elev = withElev.items.find((i) => i.kind === "elevator");
        expect(elev).toBeTruthy();
        expect(entryDoor(withElev)?.id).toBe(door.id); // original door stays entry until switched

        const switched = setEntryDoor(withElev, elev!.id);
        expect(entryDoor(switched)?.id).toBe(elev!.id);
        expect(switched.items.find((i) => i.id === door.id)?.entry).toBeUndefined();
    });
});

describe("hanging things on a wall one tile deep", () => {
    // open air in rows 0..1, the back wall in row 2, floor, the front wall in row 7
    const room = (wall = WALL): Layout => ({
        cols: 8,
        rows: 8,
        tiles: Array.from({ length: 64 }, (_, i) => {
            const [c, r] = [i % 8, Math.floor(i / 8)];
            return r < 2 ? VOID : r === 2 ? wall : r === 7 || c === 0 || c === 7 ? WALL : FLOOR_WORK;
        }),
        items: [],
    });
    const hung = (Object.keys(FOOTPRINT) as ItemKind[]).filter((kind) => layerOf(kind) === "wall");

    it.each(hung)("%s goes on the back wall with nothing above it, and nowhere else", (kind) => {
        for (const wall of [WALL, GLASS_WALL]) {
            const l = room(wall);
            expect(fits(l, kind, 3, 1)).toBe(true);
            expect(placeItem(l, kind, 3, 1).items).toHaveLength(1);
        }
        const l = room();
        expect(fits(l, kind, 3, 0)).toBe(false); // open air
        expect(fits(l, kind, 3, 2)).toBe(false); // half on the floor
        expect(fits(l, kind, 3, 4)).toBe(false); // mid-floor
        expect(fits(l, kind, 3, 6)).toBe(false); // the front wall shows no face
        expect(fits(l, kind, 0, 1)).toBe(false); // nor does a corner
        expect(fits(l, kind, 7, 1)).toBe(false);
        expect(fits(placeItem(l, kind, 3, 1), kind, 3, 1)).toBe(false); // taken
    });
    it("hangs on an inner wall one tile deep, over the floor behind it", () => {
        let l = room();
        for (let c = 1; c < 7; c++) l = paintTile(l, c, 5, WALL);
        for (const kind of hung) expect(fits(l, kind, 3, 4), kind).toBe(true);
    });
    it("also takes the wall's foot as the place pointed at", () => {
        const l = room();
        expect([0, 1, 2, 3].map((row) => rowAt(l, "clock", 3, row))).toEqual([0, 1, 1, 3]);
        expect(rowAt(l, "plant", 3, 3)).toBe(3);
    });
    it("lets the wall above be erased, but not the wall itself or the floor that shows its face", () => {
        const bumped = placeItem(paintTile(room(), 3, 1, WALL), "clock", 3, 1);
        const flat = paintTile(bumped, 3, 1, VOID);
        expect(tileAt(flat, 3, 1)).toBe(VOID);
        expect(paintTile(flat, 3, 2, VOID)).toBe(flat);
        expect(paintTile(flat, 3, 3, VOID)).toBe(flat);
        expect(tileAt(paintTile(flat, 3, 3, FLOOR_REST), 3, 3)).toBe(FLOOR_REST);
    });
    it("knows which open tiles the wall rises over, corners included", () => {
        const l = room();
        for (let c = 0; c < 8; c++) expect([0, 1, 2].map((r) => wallRises(l, c, r))).toEqual([false, true, false]);
        expect(wallRises({ ...l, tiles: l.tiles.map((t) => (t === FLOOR_WORK ? VOID : t)) }, 3, 1)).toBe(false);
    });
    it("keeps the whole face when the room is cropped, with or without anything on it", () => {
        const bare = reframe(room(), 0).layout;
        expect([bare.rows, tileAt(bare, 3, 0), tileAt(bare, 3, 1)]).toEqual([7, VOID, WALL]);
        expect(reframe(bare, 0).layout).toBe(bare);
        const l = reframe(placeItem(room(), "elevator", 3, 1), 0).layout;
        expect(l.items[0]).toMatchObject({ col: 3, row: 0 });
        expect(parseLayout(JSON.parse(JSON.stringify(l)))).toEqual(l);
        expect(problemsOf(l)).toEqual([]);
        // already cut off at the top edge: the row comes back
        const cut = { ...bare, rows: 6, tiles: bare.tiles.slice(8) };
        expect(reframe(cut, 0).layout).toEqual(bare);
    });
});

describe("moving and removing", () => {
    it("moves an item where it fits, ignoring itself", () => {
        expect(moveItem(l, desk.id, 3, 3).items.find((i) => i.id === desk.id)).toMatchObject({ col: 3, row: 3 });
        expect(moveItem(l, desk.id, 6, 3)).toBe(l); // onto the next desk
    });
    it("removes anything except the last remaining door, and promotes another door if the entry door is removed", () => {
        expect(removeItem(l, desk.id).items.some((i) => i.id === desk.id)).toBe(false);
        expect(canRemoveItem(l, door.id)).toBe(false);
        expect(removeItem(l, door.id)).toBe(l);

        const twoDoors = setEntryDoor(placeItem(l, "door", 9, 0), door.id);
        const extra = twoDoors.items.find((i) => i.kind === "door" && i.id !== door.id)!;
        expect(canRemoveItem(twoDoors, door.id)).toBe(true);
        const afterRemove = removeItem(twoDoors, door.id);
        expect(afterRemove.items.some((i) => i.id === door.id)).toBe(false);
        expect(entryDoor(afterRemove)?.id).toBe(extra.id);
        expect(afterRemove.items.find((i) => i.id === extra.id)?.entry).toBe(true);
    });
    it("finds the item under a tile, floor furniture first", () => {
        expect(itemAt(l, 3, 4)?.id).toBe(desk.id);
        expect(itemAt(l, 4, 4)).toBeUndefined(); // desks are 2 tiles wide (cols 2..3)
        expect(itemAt(l, 12, 1)?.id).toBe(door.id);
        expect(itemAt(l, 5, 12)).toBeUndefined();
    });
    it("gives desks a project, which their seat carries", () => {
        const next = setDeskProject(l, desk.id, "m\u0000/p");
        expect(seatsOf(next).find((s) => s.itemId === desk.id)?.project).toBe("m\u0000/p");
        expect(setDeskProject(next, desk.id, null).items.find((i) => i.id === desk.id)?.project).toBeNull();

        // newly placed desks start bare (chair: null -> no seat until a chair is snapped onto them)
        const withExec = placeItem(l, "executiveDesk", 4, 11);
        const exec = withExec.items.find((i) => i.kind === "executiveDesk")!;
        expect(exec).toBeTruthy();
        expect(chairOf(exec)).toBeNull();
        expect(seatsOf(withExec).find((s) => s.itemId === exec.id)).toBeUndefined();

        const bound = setDeskProject(withExec, exec.id, "m1\u0000/srv/hq");
        expect(parseLayout(JSON.parse(JSON.stringify(bound)))?.items.find((i) => i.id === exec.id)).toMatchObject({
            kind: "executiveDesk",
            project: "m1\u0000/srv/hq",
            chair: null,
        });

        // snapping a chair activates the seat and persists through parseLayout; removing it clears the seat again
        const withChair = setDeskChair(bound, exec.id, "racing");
        expect(chairOf(withChair.items.find((i) => i.id === exec.id)!)).toBe("racing");
        expect(seatsOf(withChair).find((s) => s.itemId === exec.id)?.project).toBe("m1\u0000/srv/hq");
        expect(parseLayout(JSON.parse(JSON.stringify(withChair)))?.items.find((i) => i.id === exec.id)?.chair).toBe("racing");

        const stripped = setDeskChair(withChair, exec.id, null);
        expect(chairOf(stripped.items.find((i) => i.id === exec.id)!)).toBeNull();
        expect(seatsOf(stripped).find((s) => s.itemId === exec.id)).toBeUndefined();

        // the CEO desk comes with its throne: a seat from the start, a VIP one, and it survives a save
        const withCeo = placeItem(l, "ceo_desk", 4, 11);
        const ceo = withCeo.items.find((i) => i.kind === "ceo_desk")!;
        expect(chairOf(ceo)).toBe("throne");
        expect(seatsOf(parseLayout(JSON.parse(JSON.stringify(withCeo)))!).find((s) => s.itemId === ceo.id)).toMatchObject({ kind: "desk", vip: true });
        expect(seatsOf(withCeo).filter((s) => s.vip)).toHaveLength(1);
        expect(chairOf(setDeskChair(withCeo, ceo.id, null).items.find((i) => i.id === ceo.id)!)).toBeNull();

        // legacy saved layouts without a `chair` field keep their default chair on load
        const legacy = { ...l, items: [{ id: "old-desk", kind: "desk", col: 2, row: 3 }] };
        expect(parseLayout(legacy)?.items[0]?.chair).toBe("swivel");
    });
});

describe("painting", () => {
    it("paints floors and walls", () => {
        expect(tileAt(paintTile(l, 5, 12, WALL), 5, 12)).toBe(WALL);
        expect(tileAt(paintTile(l, 5, 12, FLOOR_REST), 5, 12)).toBe(FLOOR_REST);
        expect(tileAt(paintTile(l, 0, 5, VOID), 0, 5)).toBe(VOID);
    });
    it("never paints out from under furniture", () => {
        expect(paintTile(l, 3, 4, WALL)).toBe(l); // under a desk
        expect(paintTile(l, 12, 1, FLOOR_WORK)).toBe(l); // the door's wall
        expect(paintTile(l, 12, 2, WALL)).toBe(l); // the door's way in
        expect(paintTile(l, 3, 4, FLOOR_REST)).not.toBe(l); // a floor kind is fine
    });
    it("treats glass walls as walls: things hang on them and nobody walks through", () => {
        const col = Array.from({ length: l.cols }, (_, c) => c).find((c) => fits(l, "clock", c, 0))!;
        let glass = l;
        for (let r = 0; r < 2; r++) glass = paintTile(glass, col, r, GLASS_WALL);
        expect(tileAt(glass, col, 1)).toBe(GLASS_WALL);
        expect(fits(glass, "clock", col, 0)).toBe(true);
        expect(fits(glass, "plant", col, 0)).toBe(false);
        const g = paintTile(l, 5, 12, GLASS_WALL);
        expect(blockedGrid(g)[12 * g.cols + 5]).toBe(true);
    });
    it("draws lines of tiles", () => {
        expect(lineTiles({ col: 0, row: 0 }, { col: 3, row: 1 })).toEqual([
            { col: 0, row: 0 },
            { col: 1, row: 0 },
            { col: 2, row: 1 },
            { col: 3, row: 1 },
        ]);
    });
});

describe("the canvas", () => {
    it("crops the room to what is used and keeps a margin of empty tiles around it", () => {
        const { layout: m, dc, dr } = reframe(l, 3);
        expect([m.cols, m.rows, dc, dr]).toEqual([l.cols + 6, l.rows + 6, 3, 3]);
        expect(tileAt(m, 0, 0)).toBe(VOID);
        expect(m.items.find((i) => i.id === desk.id)).toMatchObject({ col: desk.col + 3, row: desk.row + 3 });
        expect(reframe(m, 0).layout).toEqual(l);
        expect(reframe(l, 0).layout).toBe(l);
    });
    it("grows wherever you paint past the edge, left and top too", () => {
        const m = reframe(l, 2).layout;
        const grown = reframe(paintTile(m, 0, 5, FLOOR_WORK), 2);
        expect([grown.dc, grown.dr, grown.layout.cols]).toEqual([2, 0, m.cols + 2]);
        const saved = reframe(grown.layout, 0).layout;
        expect([saved.cols, tileAt(saved, 0, 3)]).toEqual([l.cols + 2, FLOOR_WORK]);
        expect(saved.items.find((i) => i.id === desk.id)).toMatchObject({ col: desk.col + 2 });
    });
    it("shrinks back when the edge is erased, never below the minimum", () => {
        const room = { cols: 9, rows: 7, tiles: Array.from({ length: 63 }, (_, i) => (i % 9 === 8 ? VOID : FLOOR_WORK)), items: [] };
        expect(reframe(room, 0).layout.cols).toBe(8);
        expect(reframe({ cols: 8, rows: 8, tiles: Array.from({ length: 64 }, (_, i) => (i === 9 ? FLOOR_WORK : VOID)), items: [] }, 0).layout.cols).toBe(MIN_SIZE);
    });
    it("caps the size", () => {
        expect(problemsOf({ ...l, cols: MAX_SPAN + 1, tiles: Array.from({ length: (MAX_SPAN + 1) * l.rows }, () => FLOOR_WORK) })).toEqual([{ kind: "tooBig" }]);
    });
});

describe("problems", () => {
    it("is happy with the default office", () => {
        expect(problemsOf(l)).toEqual([]);
    });
    it("spots seats walled off from the door", () => {
        let walled = l;
        for (let c = 1; c <= 13; c++) walled = paintTile(walled, c, 6, WALL);
        expect(problemsOf(walled)).toEqual([{ kind: "unreachable", itemIds: expect.arrayContaining(["desk-10", "desk-11", "desk-12"]) }]);
    });
});

describe("parseLayout", () => {
    it("reads a saved layout back", () => {
        expect(parseLayout(JSON.parse(JSON.stringify(l)))).toEqual(l);
        const glass = { ...l, tiles: l.tiles.map((t) => (t === WALL ? GLASS_WALL : t)) };
        expect(parseLayout(glass)).toEqual(glass);
    });
    it("rejects junk and drops bad items", () => {
        expect(parseLayout(null)).toBeNull();
        expect(parseLayout({ ...l, tiles: [1, 2] })).toBeNull();
        expect(parseLayout({ ...l, tiles: l.tiles.map(() => 9) })).toBeNull();
        expect(parseLayout({ ...l, cols: 2 })).toBeNull();
        expect(parseLayout({ ...l, items: [...l.items, { id: "x", kind: "rocket", col: 1, row: 1 }] })!.items).toHaveLength(l.items.length);
    });
});

describe("escapeStep", () => {
    it("peels one layer per press: tool, selection, then leaving", () => {
        expect(escapeStep({ toolPicked: true, selected: true, dirty: true })).toBe("drop-tool");
        expect(escapeStep({ toolPicked: false, selected: true, dirty: true })).toBe("deselect");
        expect(escapeStep({ toolPicked: false, selected: false, dirty: true })).toBe("ask");
        expect(escapeStep({ toolPicked: false, selected: false, dirty: false })).toBe("exit");
    });
});

describe("turning items", () => {
    it("flips a partition between across and along, and leaves other items alone", () => {
        const placed = placeItem(l, "partition", 5, 12);
        const id = placed.items.at(-1)!.id;
        const once = rotateItem(placed, id);
        expect(once.items.at(-1)!.rot).toBe(1);
        expect(rotateItem(once, id).items.at(-1)!.rot).toBe(0);
        const sofa = l.items.find((it) => it.kind === "sofa")!;
        expect(rotateItem(l, sofa.id)).toBe(l);
    });
    it("keeps the facing through save and load, dropping it on items that cannot turn", () => {
        const base = { ...l, items: [{ id: "p", kind: "partition", col: 5, row: 12, rot: 1 }, { id: "b", kind: "bin", col: 6, row: 12, rot: 3 }] };
        const back = parseLayout(JSON.parse(JSON.stringify(base)))!;
        expect(back.items).toEqual([{ id: "p", kind: "partition", col: 5, row: 12, rot: 1 }, { id: "b", kind: "bin", col: 6, row: 12 }]);
    });
});

describe("the couch", () => {
    it("turns all four ways, swapping its footprint, and refuses a turn with no room", () => {
        const placed = placeItem(l, "sofa", 3, 12);
        const id = placed.items.at(-1)!.id;
        const once = rotateItem(placed, id);
        expect(once.items.at(-1)!.rot).toBe(1);
        expect(sizeOf(once.items.at(-1)!)).toMatchObject({ w: 1, h: 2 });
        expect(rotateItem(rotateItem(once, id), id).items.at(-1)!.rot).toBe(3);
        const wall = placeItem(placed, "plant", 3, 13);
        expect(rotateItem(wall, id)).toBe(wall);
    });
    it("seats two on each facing, behind the couch when you see its back", () => {
        const base = { ...l, items: [{ id: "s", kind: "sofa" as const, col: 5, row: 12 }] };
        for (const rot of [0, 1, 2, 3]) {
            const seats = seatsOf({ ...base, items: [{ ...base.items[0]!, rot }] });
            expect(seats).toHaveLength(2);
            expect(seats.every((s) => s.layer === (rot === 2 ? "behind" : "front"))).toBe(true);
        }
    });
});

it("only takes kitchen things on kitchen floor", () => {
    const l = defaultLayout();
    for (const kind of ["fridge", "vending", "boba", "coffee", "snackTable"] as const) {
        expect(fits(l, kind, 3, 11)).toBe(false);
        expect(fits(l, kind, 16, 12)).toBe(true);
    }
    expect(fits(l, "arcade", 3, 11)).toBe(true);
});

describe("kitchen counters and what stands on them", () => {
    const base = defaultLayout();
    const room = { ...base, items: base.items.filter((i) => i.row < 10 || i.col < 15) };
    const at = (l: typeof room, col: number, row: number) => l.items.filter((i) => i.col === col && i.row === row).map((i) => i.kind).sort();

    it("puts one appliance on a counter, and brings a counter along on bare kitchen floor", () => {
        const oak = placeItem(room, "counter", 16, 11, "oak");
        expect(oak.items.at(-1)).toMatchObject({ kind: "counter", finish: "oak" });
        const set = placeItem(oak, "toaster", 16, 11);
        expect(at(set, 16, 11)).toEqual(["counter", "toaster"]);
        expect(placeItem(set, "coffee", 16, 11)).toBe(set);
        expect(at(placeItem(room, "microwave", 17, 11), 17, 11)).toEqual(["counter", "microwave"]);
        expect(fits(placeItem(room, "fridge", 18, 11), "toaster", 18, 11)).toBe(false);
        expect(fits(room, "toaster", 3, 11)).toBe(false);
    });

    it("moves an appliance alone, and a counter with what stands on it", () => {
        const l = placeItem(placeItem(placeItem(room, "counter", 16, 11), "toaster", 16, 11), "counter", 18, 11);
        const id = (kind: string, col: number) => l.items.find((i) => i.kind === kind && i.col === col)!.id;
        const shifted = moveItem(l, id("toaster", 16), 18, 11);
        expect([at(shifted, 16, 11), at(shifted, 18, 11)]).toEqual([["counter"], ["counter", "toaster"]]);
        const carried = moveItem(l, id("counter", 16), 16, 12);
        expect([at(carried, 16, 11), at(carried, 16, 12)]).toEqual([[], ["counter", "toaster"]]);
        expect(at(removeItem(l, id("counter", 16)), 16, 11)).toEqual([]);
        expect(at(removeItem(l, id("toaster", 16)), 16, 11)).toEqual(["counter"]);
    });

    it("picks the appliance where it is drawn and the counter by its front", () => {
        const l = placeItem(room, "toaster", 16, 11);
        expect(itemAtPoint(l, 16.5, 10.6)?.kind).toBe("toaster");
        expect(itemAtPoint(l, 16.5, 11.2)?.kind).toBe("toaster");
        expect(itemAtPoint(l, 16.5, 11.7)?.kind).toBe("counter");
    });

    it("gives appliances of older saved rooms a counter, once, and keeps finishes", () => {
        const old = { ...room, items: [...room.items, { id: "coffee-1", kind: "coffee" as const, col: 16, row: 11 }] };
        const read = parseLayout(old)!;
        expect(at(read, 16, 11)).toEqual(["coffee", "counter"]);
        expect(parseLayout(read)).toEqual(read);
        const slate = setCounterFinish(read, read.items.at(-1)!.id, "slate");
        expect(parseLayout(slate)!.items.at(-1)!.finish).toBe("slate");
    });
});

describe("furniture from office packs", () => {
    it("remembers its pack through placing, saving and loading, and drops malformed ones", () => {
        const base = { ...defaultLayout(), items: [] };
        const placed = placeItem(base, "plant", 3, 5, undefined, "nebula/crystal");
        expect(placed.items[0]).toMatchObject({ kind: "plant", skin: "nebula/crystal" });
        expect(parseLayout(JSON.parse(JSON.stringify(placed)))?.items[0]?.skin).toBe("nebula/crystal");
        for (const skin of ["nebula", "../x", "a/b/c", "", 7]) {
            const read = parseLayout({ ...placed, items: [{ ...placed.items[0], skin }] });
            expect(read?.items[0]?.kind, String(skin)).toBe("plant");
            expect(read?.items[0]?.skin, String(skin)).toBeUndefined();
        }
    });
});
