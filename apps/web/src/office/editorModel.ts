// Editing the office layout: paint floors and walls (the room is a canvas that grows wherever you paint), place,
// move and remove furniture, give desks a project, and check that everyone can still walk from the door to every seat. Pure, so it can
// be tested; every edit returns a new layout, or the same one when the edit isn't allowed.

import { FLOOR_KITCHEN, isFloorTile, isWallTile, TILE_MAX, approachTile, blockedGrid, DEFAULT_CHAIR, doorTile, entryDoor, findPath, FLOOR_WORK, FOOTPRINT, sizeOf, isChairKind, isCounterFinish, isDeskKind, isSkin, isDoorKind, layerOf, placedChair, seatsOf, tileAt, TURNS, rotOf, VOID, WALL, wallRises, type ChairKind, type CounterFinish, type Item, type ItemKind, type ItemLayer, type Layout, type Tile } from "./officeModel";

export const MIN_SIZE = 6;

export const ITEM_KINDS = Object.keys(FOOTPRINT) as ItemKind[];



/** Footprint tiles of an item placed at (col, row). */
function cells(kind: ItemKind, col: number, row: number, rot = 0): [number, number][] {
    const f = sizeOf({ kind, rot });
    const out: [number, number][] = [];
    for (let r = row; r < row + f.h; r++) for (let c = col; c < col + f.w; c++) out.push([c, r]);
    return out;
}

const overlaps = (a: Pick<Item, "kind" | "col" | "row" | "rot">, b: Pick<Item, "kind" | "col" | "row" | "rot">) => {
    const fa = sizeOf(a);
    const fb = sizeOf(b);
    return a.col < b.col + fb.w && b.col < a.col + fa.w && a.row < b.row + fb.h && b.row < a.row + fa.h;
};

/** Kitchen things only stand on kitchen floor. */
const KITCHEN_ONLY: readonly ItemKind[] = ["fridge", "vending", "boba", "coffee", "snackTable", "toaster", "microwave", "counter", "espresso", "mugs", "pastries"];

/** Whether a wall item covering column `c` down to row `foot` has wall behind it. Its foot is on a wall tile; what is above
 *  is wall too, or covered by the face of that tile, which shows (two tiles tall) wherever there is floor in front. */
function hangs(l: Layout, c: number, top: number, foot: number): boolean {
    if (!isWallTile(tileAt(l, c, foot))) return false;
    if (isFloorTile(tileAt(l, c, foot + 1))) return true;
    for (let r = top; r < foot; r++) if (!isWallTile(tileAt(l, c, r))) return false;
    return true;
}

/** Whether an item of `kind` fits at (col, row): wall items on a wall's face (doors/elevators also need floor below every
 *  column of their opening), the rest on floor, never on top of another item of the same layer. Kitchen appliances
 *  go on a counter, or on free floor (they bring a counter with them, see `withCounters`). */
export function fits(l: Layout, kind: ItemKind, col: number, row: number, ignore?: string, rot = 0): boolean {
    const f = sizeOf({ kind, rot });
    const kitchen = KITCHEN_ONLY.includes(kind);
    if (f.onWall) {
        for (let c = col; c < col + f.w; c++) if (!hangs(l, c, row, row + f.h - 1)) return false;
    } else {
        for (const [c, r] of cells(kind, col, row, rot)) {
            const t = tileAt(l, c, r);
            if (kitchen ? t !== FLOOR_KITCHEN : !isFloorTile(t)) return false;
        }
    }
    if (isDoorKind(kind)) {
        for (let c = col; c < col + f.w; c++) if (!isFloorTile(tileAt(l, c, row + f.h))) return false;
    }
    const layer = layerOf(kind);
    return !l.items.some(
        (it) => it.id !== ignore && (layerOf(it.kind) === layer || (layer === "counter" && layerOf(it.kind) === "floor" && it.kind !== "counter")) && overlaps(it, { kind, col, row, rot }),
    );
}

/** The row an item goes to when (col, row) is pointed at: a wall item also hangs when the pointer is on the wall's foot. */
export function rowAt(l: Layout, kind: ItemKind, col: number, row: number): number {
    const up = row - FOOTPRINT[kind].h + 1;
    return layerOf(kind) === "wall" && !fits(l, kind, col, row) && fits(l, kind, col, up) ? up : row;
}

/** The counter on a tile. */
export const counterAt = (l: Pick<Layout, "items">, col: number, row: number): Item | undefined => l.items.find((i) => i.kind === "counter" && i.col === col && i.row === row);

/** What stands on a counter. */
export const itemsOn = (l: Pick<Layout, "items">, it: Item): Item[] => (it.kind === "counter" ? l.items.filter((i) => layerOf(i.kind) === "counter" && i.col === it.col && i.row === it.row) : []);

/** Puts a counter under every appliance that has none: rooms saved when the cabinet was part of the appliance, and
 *  appliances dropped on bare floor. */
export function withCounters(l: Layout): Layout {
    const added: Item[] = [];
    for (const it of l.items) {
        if (layerOf(it.kind) !== "counter" || counterAt(l, it.col, it.row) || counterAt({ items: added }, it.col, it.row)) continue;
        let id = `counter-${it.id}`;
        while (l.items.some((i) => i.id === id)) id += "-0";
        added.push({ id, kind: "counter", col: it.col, row: it.row });
    }
    return added.length ? { ...l, items: [...l.items, ...added] } : l;
}

function newId(l: Layout, kind: ItemKind): string {
    const ids = new Set(l.items.map((i) => i.id));
    for (let n = l.items.length; ; n++) if (!ids.has(`${kind}-${n}`)) return `${kind}-${n}`;
}

/** Adds a piece of furniture (`finish`: a counter's cabinets, `skin`: an office pack's own piece). Desks start without a chair (snap one from Chairs); the first door becomes the entry door. */
export function placeItem(l: Layout, kind: ItemKind, col: number, row: number, finish?: CounterFinish, skin?: string): Layout {
    if (!fits(l, kind, col, row)) return l;
    const firstDoor = isDoorKind(kind) && !l.items.some((i) => isDoorKind(i.kind));
    return withCounters({
        ...l,
        items: [
            ...l.items,
            {
                id: newId(l, kind),
                kind,
                col,
                row,
                ...(isDeskKind(kind) ? { chair: placedChair(kind) } : {}),
                ...(firstDoor ? { entry: true } : {}),
                ...(kind === "counter" && finish ? { finish } : {}),
                ...(skin ? { skin } : {}),
            },
        ],
    });
}

/** Moves an item where it fits; a counter takes along what stands on it. */
export function moveItem(l: Layout, id: string, col: number, row: number): Layout {
    const it = l.items.find((i) => i.id === id);
    if (!it || (it.col === col && it.row === row) || !fits(l, it.kind, col, row, id, rotOf(it))) return l;
    const along = new Set([id, ...itemsOn(l, it).map((i) => i.id)]);
    return withCounters({ ...l, items: l.items.map((i) => (along.has(i.id) ? { ...i, col, row } : i)) });
}

/** True when an item can be removed (the office must keep at least one door/elevator). */
export function canRemoveItem(l: Layout, id: string): boolean {
    const it = l.items.find((i) => i.id === id);
    if (!it) return false;
    if (!isDoorKind(it.kind)) return true;
    return l.items.filter((i) => isDoorKind(i.kind)).length > 1;
}

/** Removes an item, and what stands on it when it is a counter. The last remaining door/elevator stays; removing the entry door promotes another door. */
export function removeItem(l: Layout, id: string): Layout {
    if (!canRemoveItem(l, id)) return l;
    const removed = l.items.find((i) => i.id === id)!;
    const gone = new Set([id, ...itemsOn(l, removed).map((i) => i.id)]);
    const remaining = l.items.filter((i) => !gone.has(i.id));
    if (isDoorKind(removed.kind) && removed.entry && !remaining.some((i) => isDoorKind(i.kind) && i.entry)) {
        const nextDoor = remaining.find((i) => isDoorKind(i.kind));
        if (nextDoor) return { ...l, items: remaining.map((i) => (i.id === nextDoor.id ? { ...i, entry: true } : i)) };
    }
    return { ...l, items: remaining };
}

/** Marks one door or elevator as the office's entry door (and clears the flag on all other doors). */
export function setEntryDoor(l: Layout, id: string): Layout {
    const target = l.items.find((i) => i.id === id && isDoorKind(i.kind));
    if (!target) return l;
    return {
        ...l,
        items: l.items.map((i) => {
            if (!isDoorKind(i.kind)) return i;
            if (i.id === id) return { ...i, entry: true };
            if (!i.entry) return i;
            const { entry: _drop, ...rest } = i;
            return rest;
        }),
    };
}

/** Gives a desk to a project (a projectKey), or to anyone (null). */
export function setDeskProject(l: Layout, id: string, project: string | null): Layout {
    return { ...l, items: l.items.map((i) => (i.id === id && isDeskKind(i.kind) ? { ...i, project } : i)) };
}

/** Attaches a chair to a desk, or removes its chair when `chair` is null. */
export function setDeskChair(l: Layout, id: string, chair: ChairKind | null): Layout {
    return {
        ...l,
        items: l.items.map((i) => (i.id === id && isDeskKind(i.kind) ? { ...i, chair } : i)),
    };
}

/** Changes a counter's cabinets. */
export function setCounterFinish(l: Layout, id: string, finish: CounterFinish): Layout {
    return { ...l, items: l.items.map((i) => (i.id === id && i.kind === "counter" ? { ...i, finish } : i)) };
}

/** Turns an item to its next facing (R in the editor). Items that cannot turn are left as they are. */
export function rotateItem(l: Layout, id: string): Layout {
    const it = l.items.find((i) => i.id === id);
    if (!it || !canRotate(it.kind)) return l;
    const rot = (rotOf(it) + 1) % TURNS[it.kind]!;
    if (!fits(l, it.kind, it.col, it.row, id, rot)) return l;
    return { ...l, items: l.items.map((i) => (i.id === id ? { ...i, rot } : i)) };
}

export const canRotate = (kind: ItemKind): boolean => (TURNS[kind] ?? 1) > 1;

/** The item on a tile: what stands on a counter first, then floor furniture, then what hangs on the wall. */
export function itemAt(l: Layout, col: number, row: number): Item | undefined {
    const hit = (layer: ItemLayer) => l.items.findLast((it) => layerOf(it.kind) === layer && overlaps(it, { kind: "plant", col, row, rot: 0 }));
    return hit("counter") ?? hit("floor") ?? hit("wall");
}

/** How far (in tiles) an appliance on a counter is drawn above the counter's own tile, and how far down into it. */
export const RISE = 0.8;
const SINK = 0.35;

/** The item under a point (tile units, fractions count): an appliance is picked where it is drawn, above the counter's
 *  front, so the counter below it can be picked too. */
export function itemAtPoint(l: Layout, x: number, y: number): Item | undefined {
    const col = Math.floor(x);
    const top = l.items.findLast((it) => layerOf(it.kind) === "counter" && it.col === col && y >= it.row - RISE && y < it.row + SINK);
    if (top) return top;
    return counterAt(l, col, Math.floor(y)) ?? itemAt(l, col, Math.floor(y));
}

/** Paints one tile (a floor kind, WALL, GLASS_WALL, or VOID to erase). Refused when it would leave furniture standing on the wrong
 *  tile, so painting never deletes anything. */
export function paintTile(l: Layout, col: number, row: number, tile: Tile): Layout {
    if (col < 0 || row < 0 || col >= l.cols || row >= l.rows || tileAt(l, col, row) === tile) return l;
    const tiles = [...l.tiles];
    tiles[row * l.cols + col] = tile;
    const next = { ...l, tiles };
    const touched = l.items.filter(
        (it) =>
            cells(it.kind, it.col, it.row, rotOf(it)).some(([c, r]) => c === col && r === row) ||
            (layerOf(it.kind) === "wall" && row === it.row + FOOTPRINT[it.kind].h && col >= it.col && col < it.col + FOOTPRINT[it.kind].w),
    );
    return touched.every((it) => fits(next, it.kind, it.col, it.row, it.id, rotOf(it))) ? next : l;
}

/** Tiles on the straight line between two tiles (for painting with a drag that skips tiles). */
export function lineTiles(a: { col: number; row: number }, b: { col: number; row: number }): { col: number; row: number }[] {
    const n = Math.max(Math.abs(b.col - a.col), Math.abs(b.row - a.row));
    const out: { col: number; row: number }[] = [];
    for (let i = 0; i <= n; i++) out.push({ col: Math.round(a.col + ((b.col - a.col) * i) / (n || 1)), row: Math.round(a.row + ((b.row - a.row) * i) / (n || 1)) });
    return out;
}

/** Furthest the room can grow on each axis (tiles). Meant to never get in the way: a safety cap, not a size. */
export const MAX_SPAN = 256;

/** The tiles in use (anything that isn't empty, the faces of the back walls, plus all furniture), as [c0, r0, c1, r1) or null for an empty room. */
export function contentBounds(l: Layout): [number, number, number, number] | null {
    let [c0, r0, c1, r1] = [Infinity, Infinity, -Infinity, -Infinity];
    const add = (c: number, r: number) => ([c0, r0, c1, r1] = [Math.min(c0, c), Math.min(r0, r), Math.max(c1, c + 1), Math.max(r1, r + 1)]);
    // from -1: the face of a wall in the top row sticks out over it
    for (let r = -1; r < l.rows; r++) for (let c = 0; c < l.cols; c++) if (tileAt(l, c, r) !== VOID || wallRises(l, c, r)) add(c, r);
    for (const it of l.items) for (const [c, r] of cells(it.kind, it.col, it.row)) add(c, r);
    return c0 === Infinity ? null : [c0, r0, c1, r1];
}

/**
 * The office is a canvas with no fixed size: this crops the room to what is in use and adds `margin` empty tiles on
 * every side (the editor keeps a margin so you can always paint further out; saving crops with margin 0). `dc`/`dr`:
 * how far everything moved right/down. Never smaller than MIN_SIZE (padded on the right/bottom).
 */
export function reframe(l: Layout, margin: number): { layout: Layout; dc: number; dr: number } {
    const [c0, r0, c1, r1] = contentBounds(l) ?? [0, 0, l.cols, l.rows];
    const dc = margin - c0;
    const dr = margin - r0;
    const cols = Math.max(MIN_SIZE, c1 - c0 + 2 * margin);
    const rows = Math.max(MIN_SIZE, r1 - r0 + 2 * margin);
    if (!dc && !dr && cols === l.cols && rows === l.rows) return { layout: l, dc: 0, dr: 0 };
    const tiles: Tile[] = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) tiles.push(tileAt(l, c - dc, r - dr));
    return { layout: { cols, rows, tiles, items: l.items.map((it) => ({ ...it, col: it.col + dc, row: it.row + dr })) }, dc, dr };
}

export type Problem = { kind: "tooBig" } | { kind: "noDoor" } | { kind: "unreachable"; itemIds: string[] };

/** What stops a layout from working: past the size cap, no door, or seats nobody can walk to from the door. */
export function problemsOf(l: Layout): Problem[] {
    const b = contentBounds(l);
    if (b && (b[2] - b[0] > MAX_SPAN || b[3] - b[1] > MAX_SPAN)) return [{ kind: "tooBig" }];
    const door = entryDoor(l);
    if (!door || !fits(l, door.kind, door.col, door.row, door.id)) return [{ kind: "noDoor" }];
    const blocked = blockedGrid(l);
    const from = doorTile(l);
    const bad = new Set<string>();
    for (const seat of seatsOf(l)) if (!findPath(l, blocked, from, approachTile(l, blocked, seat)).length) bad.add(seat.itemId);
    return bad.size ? [{ kind: "unreachable", itemIds: [...bad] }] : [];
}

/** A saved layout (from account settings), or null when it is missing or broken. */
export function parseLayout(raw: unknown): Layout | null {
    if (!raw || typeof raw !== "object") return null;
    const v = raw as Record<string, unknown>;
    const { cols, rows, tiles, items } = v;
    if (typeof cols !== "number" || typeof rows !== "number" || !Number.isInteger(cols) || !Number.isInteger(rows)) return null;
    if (cols < MIN_SIZE || rows < MIN_SIZE || cols > MAX_SPAN || rows > MAX_SPAN) return null;
    if (!Array.isArray(tiles) || tiles.length !== cols * rows || !tiles.every((t) => Number.isInteger(t) && t >= VOID && t <= TILE_MAX)) return null;
    if (!Array.isArray(items)) return null;
    const ok = items.filter(
        (it): it is Item =>
            it &&
            typeof it.id === "string" &&
            ITEM_KINDS.includes(it.kind) &&
            Number.isInteger(it.col) &&
            Number.isInteger(it.row) &&
            (it.project === undefined || it.project === null || typeof it.project === "string") &&
            (it.chair === undefined || it.chair === null || isChairKind(it.chair)) &&
            (it.entry === undefined || typeof it.entry === "boolean") &&
            (it.rot === undefined || Number.isInteger(it.rot)) &&
            (it.finish === undefined || isCounterFinish(it.finish)),
    );
    return withCounters({
        cols,
        rows,
        tiles: tiles as Tile[],
        items: ok.map((it) => ({
            id: it.id,
            kind: it.kind,
            col: it.col,
            row: it.row,
            ...(isDeskKind(it.kind) && it.project ? { project: it.project } : {}),
            ...(isDeskKind(it.kind) ? { chair: it.chair === undefined ? DEFAULT_CHAIR[it.kind] : it.chair } : {}),
            ...(isDoorKind(it.kind) && it.entry ? { entry: true } : {}),
            ...(rotOf(it) ? { rot: rotOf(it) } : {}),
            ...(it.kind === "counter" && it.finish ? { finish: it.finish } : {}),
            ...(isSkin(it.skin) ? { skin: it.skin } : {}),
        })),
    });
}

/** What Escape does in the editor, one layer at a time: drop the picked tool, then the selection, then leave
 *  (straight away when nothing changed, else by asking whether to save first). */
export type EscapeStep = "drop-tool" | "deselect" | "exit" | "ask";

export function escapeStep(s: { toolPicked: boolean; selected: boolean; dirty: boolean }): EscapeStep {
    if (s.toolPicked) return "drop-tool";
    if (s.selected) return "deselect";
    return s.dirty ? "ask" : "exit";
}
