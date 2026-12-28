// The office, without any look: a tile grid, the furniture on it, and where agents can sit or walk.
// Styles (./styles) decide how each tile and item is drawn; nothing here knows about colors.

export const TILE = 16;

/** 0 = nothing (outside), 1 = wall, 2..4 = floor (2 work, 3 rest, 4 kitchen), 5 = glass wall. */
export type Tile = number;
export const VOID = 0;
export const WALL = 1;
export const FLOOR_WORK = 2;
export const FLOOR_REST = 3;
export const FLOOR_KITCHEN = 4;
/** A wall you can see the sky through. Behaves like a wall everywhere except the art. */
export const GLASS_WALL = 5;
export const TILE_MAX = GLASS_WALL;

export const isWallTile = (t: Tile): boolean => t === WALL || t === GLASS_WALL;
export const isFloorTile = (t: Tile): boolean => t >= FLOOR_WORK && t <= FLOOR_KITCHEN;

export type DeskKind = "desk" | "itDesk" | "studyDesk" | "researchDesk" | "commsDesk" | "analystDesk" | "securityDesk" | "tradingDesk" | "videoDesk" | "executiveDesk" | "ceo_desk";

export type ChairKind = "swivel" | "wooden" | "library" | "task" | "mesh" | "command" | "racing" | "throne";

export type ItemKind = DeskKind | "sofa" | "table" | "plant" | "tallPlant" | "shelf" | "painting" | "clock" | "window" | "door" | "elevator" | "coffee" | "bin" | "board" | "partition" | "cushion" | "printer" | "aquarium" | "rack" | "fridge" | "vending" | "boba" | "snackTable" | "tv" | "pingpong" | "treadmill" | "weights" | "arcade" | "toaster" | "microwave" | "lamp" | "lavaLamp" | "mushroomLamp" | "moonLamp" | "lantern" | "starLamp" | "plasma_orb" | "sunset_lamp" | "crystal_obelisk" | "neon_pillar" | "jellyfish_lamp" | "centerpiece" | "counter" | "espresso" | "mugs" | "pastries";

/** What a kitchen counter's cabinets are made of; the quartz top is the same on all, so any of them join up. */
export type CounterFinish = "white" | "slate" | "oak";
export const COUNTER_FINISHES: readonly CounterFinish[] = ["white", "slate", "oak"];
export const isCounterFinish = (v: unknown): v is CounterFinish => (COUNTER_FINISHES as readonly unknown[]).includes(v);
export const finishOf = (it: Pick<Item, "finish">): CounterFinish => it.finish ?? "white";

export const DESK_KINDS: readonly DeskKind[] = ["desk", "itDesk", "studyDesk", "researchDesk", "commsDesk", "analystDesk", "securityDesk", "tradingDesk", "videoDesk", "executiveDesk", "ceo_desk"];

export const CHAIR_KINDS: readonly ChairKind[] = ["swivel", "wooden", "library", "task", "mesh", "command", "racing", "throne"];

export const isDeskKind = (kind: ItemKind): kind is DeskKind => (DESK_KINDS as readonly string[]).includes(kind);

export const isChairKind = (kind: unknown): kind is ChairKind => typeof kind === "string" && (CHAIR_KINDS as readonly string[]).includes(kind);

/** Fallback chair used only when migrating legacy saved desks that predate explicit chairs. */
export const DEFAULT_CHAIR: Record<DeskKind, ChairKind> = {
    desk: "swivel",
    itDesk: "mesh",
    studyDesk: "wooden",
    researchDesk: "library",
    commsDesk: "task",
    analystDesk: "mesh",
    securityDesk: "command",
    tradingDesk: "racing",
    videoDesk: "racing",
    executiveDesk: "throne",
    ceo_desk: "throne",
};

/** The chair a freshly placed desk comes with: the CEO desk starts with a throne (a choice like any other, never part of
 *  its art), every other desk starts bare. */
export const placedChair = (kind: ItemKind): ChairKind | null => (kind === "ceo_desk" ? DEFAULT_CHAIR.ceo_desk : null);

/** The chair attached to a desk, or null when the desk has no chair yet. */
export const chairOf = (it: Pick<Item, "kind" | "chair">): ChairKind | null => (isDeskKind(it.kind) ? (it.chair ?? null) : null);

export const isDoorKind = (kind: ItemKind): boolean => kind === "door" || kind === "elevator";

/** Tiles an item covers. Wall items hang on a wall's face (two tiles tall, also on a wall one tile deep) and block nothing; `onCounter` items stand on a kitchen counter. */
export const FOOTPRINT: Record<ItemKind, { w: number; h: number; onWall?: boolean; onCounter?: boolean }> = {
    desk: { w: 2, h: 2 },
    itDesk: { w: 2, h: 2 },
    studyDesk: { w: 2, h: 2 },
    researchDesk: { w: 3, h: 2 },
    commsDesk: { w: 2, h: 2 },
    analystDesk: { w: 3, h: 2 },
    securityDesk: { w: 3, h: 2 },
    tradingDesk: { w: 3, h: 2 },
    videoDesk: { w: 4, h: 2 },
    executiveDesk: { w: 4, h: 2 },
    ceo_desk: { w: 3, h: 2 },
    sofa: { w: 2, h: 1 },
    table: { w: 2, h: 2 },
    plant: { w: 1, h: 1 },
    tallPlant: { w: 2, h: 1 },
    shelf: { w: 2, h: 2, onWall: true },
    painting: { w: 2, h: 2, onWall: true },
    clock: { w: 1, h: 2, onWall: true },
    window: { w: 2, h: 2, onWall: true },
    door: { w: 1, h: 2, onWall: true },
    elevator: { w: 2, h: 2, onWall: true },
    coffee: { w: 1, h: 1, onCounter: true },
    bin: { w: 1, h: 1 },
    board: { w: 2, h: 2, onWall: true },
    partition: { w: 1, h: 1 },
    cushion: { w: 1, h: 1 },
    printer: { w: 1, h: 1 },
    aquarium: { w: 2, h: 1 },
    rack: { w: 1, h: 1 },
    fridge: { w: 1, h: 1 },
    vending: { w: 1, h: 1 },
    boba: { w: 1, h: 1, onCounter: true },
    snackTable: { w: 2, h: 1 },
    tv: { w: 2, h: 1 },
    pingpong: { w: 3, h: 2 },
    treadmill: { w: 2, h: 1 },
    weights: { w: 2, h: 1 },
    arcade: { w: 1, h: 1 },
    toaster: { w: 1, h: 1, onCounter: true },
    microwave: { w: 1, h: 1, onCounter: true },
    lamp: { w: 1, h: 1 },
    lavaLamp: { w: 1, h: 1 },
    mushroomLamp: { w: 1, h: 1 },
    moonLamp: { w: 1, h: 1 },
    lantern: { w: 1, h: 1 },
    starLamp: { w: 1, h: 1 },
    plasma_orb: { w: 1, h: 1 },
    sunset_lamp: { w: 1, h: 1 },
    crystal_obelisk: { w: 1, h: 1 },
    neon_pillar: { w: 1, h: 1 },
    jellyfish_lamp: { w: 1, h: 1 },
    centerpiece: { w: 2, h: 2 },
    counter: { w: 1, h: 1 },
    espresso: { w: 1, h: 1, onCounter: true },
    mugs: { w: 1, h: 1, onCounter: true },
    pastries: { w: 1, h: 1, onCounter: true },
};

/** The three layers things are placed on. Only items of one layer get in each other's way. */
export type ItemLayer = "wall" | "floor" | "counter";
export const layerOf = (kind: ItemKind): ItemLayer => (FOOTPRINT[kind].onWall ? "wall" : FOOTPRINT[kind].onCounter ? "counter" : "floor");

/** How many ways an item can face (cycled with R in the editor). A partition runs across (0) or along (1) the room. */
export const TURNS: Partial<Record<ItemKind, number>> = { partition: 2, sofa: 4 };

/** The way an item faces, 0 when it cannot turn. */
export const rotOf = (it: Pick<Item, "kind" | "rot">): number => ((it.rot ?? 0) % (TURNS[it.kind] ?? 1) + (TURNS[it.kind] ?? 1)) % (TURNS[it.kind] ?? 1);

/** Tiles an item covers once turned: a quarter turn swaps width and height. */
export const sizeOf = (it: Pick<Item, "kind" | "rot">): { w: number; h: number; onWall?: boolean; onCounter?: boolean } => {
    const f = FOOTPRINT[it.kind];
    return rotOf(it) % 2 === 1 ? { ...f, w: f.h, h: f.w } : f;
};

/** Seat position (in art pixels from a desk's top-left corner) so each chibi aligns cleanly with its chair. */
export const DESK_SEAT: Record<DeskKind, { x: number; y: number }> = {
    desk: { x: 9, y: 18 },
    itDesk: { x: 9, y: 18 },
    studyDesk: { x: 9, y: 18 },
    researchDesk: { x: 24, y: 18 },
    commsDesk: { x: 9, y: 18 },
    analystDesk: { x: 24, y: 18 },
    securityDesk: { x: 24, y: 18 },
    tradingDesk: { x: 24, y: 18 },
    videoDesk: { x: 32, y: 18 },
    executiveDesk: { x: 32, y: 18 },
    ceo_desk: { x: 24, y: 18 },
};

/** A placed piece of furniture. `finish` = a counter's cabinets. A desk can belong to a project and override its chair; a door/elevator can be marked `entry`; `rot` = which way a turnable item faces; `skin` = an office pack's own piece (`pack/item`), drawn as its kind elsewhere. */
export type Item = { id: string; kind: ItemKind; col: number; row: number; project?: string | null; chair?: ChairKind | null; entry?: boolean; rot?: number; finish?: CounterFinish; skin?: string };

export const isSkin = (v: unknown): v is string => typeof v === "string" && /^[a-z0-9-]{1,48}\/[a-z0-9-]{1,48}$/.test(v);

/** Floor kinds decide the areas: work floor is where seatless workers stand, rest and kitchen floor where resters do. */
export type Area = "work" | "rest";

export type Layout = { cols: number; rows: number; tiles: Tile[]; items: Item[] };

export const tileAt = (l: Layout, col: number, row: number): Tile => (col < 0 || row < 0 || col >= l.cols || row >= l.rows ? VOID : (l.tiles[row * l.cols + col] ?? VOID));

/** Whether an empty tile is covered by the back wall below it: a wall's face is two tiles tall, so it rises over the open
 *  air behind it. The rest of that run of wall (its corners) comes up along with the face, which keeps the roofline flat. */
export function wallRises(l: Layout, col: number, row: number): boolean {
    if (tileAt(l, col, row) !== VOID) return false;
    for (const dir of [1, -1]) for (let c = col; isWallTile(tileAt(l, c, row + 1)); c += dir) if (isFloorTile(tileAt(l, c, row + 2))) return true;
    return false;
}

/** Where an agent sits, in tile units (fractions allowed: a desk seat is in its middle). `front` = drawn over its
 *  furniture, `behind` = the furniture hides it. `project` = the desk's project (null: anyone's).
 *  `vip` = pinned sessions get it first. */
export type Seat = { id: string; kind: "desk" | "rest"; itemId: string; x: number; y: number; layer: "front" | "behind"; project: string | null; vip?: boolean };

/** The two places on a couch, whichever way it faces: 0 down, 1 right, 2 up (you see its back), 3 left. */
export function couchPlaces(it: Pick<Item, "kind" | "rot" | "col" | "row">): Pick<Seat, "x" | "y" | "layer">[] {
    const rot = rotOf(it);
    return [0, 1].map((i) => ({
        ...[
            { x: it.col + 0.5 + i, y: it.row + 0.75 },
            { x: it.col + 0.62, y: it.row + 0.8 + i },
            { x: it.col + 0.5 + i, y: it.row + 0.5 },
            { x: it.col + 0.38, y: it.row + 0.8 + i },
        ][rot]!,
        layer: rot === 2 ? "behind" : "front",
    }));
}

/** Seats from the furniture: one chair behind each desk that has a chair attached, and two spots on each sofa. */
export function seatsOf(l: Layout): Seat[] {
    const out: Seat[] = [];
    for (const it of l.items) {
        const base = { itemId: it.id, project: isDeskKind(it.kind) ? (it.project ?? null) : null };
        if (isDeskKind(it.kind) && chairOf(it)) {
            const pos = DESK_SEAT[it.kind];
            out.push({ ...base, id: `${it.id}:0`, kind: "desk", x: it.col + pos.x / TILE, y: it.row + pos.y / TILE, layer: "behind", ...(it.kind === "ceo_desk" ? { vip: true } : {}) });
        }
        if (it.kind === "sofa") {
            couchPlaces(it).forEach((place, i) => out.push({ ...base, id: `${it.id}:${i}`, kind: "rest", ...place }));
        }
    }
    return out;
}

/** True where nobody can stand: walls, outside, and floor furniture. */
export function blockedGrid(l: Layout): boolean[] {
    const g = l.tiles.map((t) => !isFloorTile(t));
    for (const it of l.items) {
        const f = sizeOf(it);
        if (f.onWall) continue;
        for (let r = it.row; r < it.row + f.h; r++) for (let c = it.col; c < it.col + f.w; c++) if (c >= 0 && r >= 0 && c < l.cols && r < l.rows) g[r * l.cols + c] = true;
    }
    return g;
}

/** Whether going straight from one point to another (tile units) stays on floor: no wall or open air on the way. */
export function clearLine(l: Layout, from: { x: number; y: number }, to: { x: number; y: number }): boolean {
    const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) * 8));
    for (let i = 0; i <= steps; i++) if (!isFloorTile(tileAt(l, Math.floor(from.x + ((to.x - from.x) * i) / steps), Math.floor(from.y + ((to.y - from.y) * i) / steps)))) return false;
    return true;
}

/**
 * The way somebody walks, as tiles, both ends included: never through a wall, around furniture whenever it can, and
 * over it only where there is no other way (getting out of a chair boxed in by its desk). [] when walls cut it off.
 */
export function walkPath(l: Layout, blocked: readonly boolean[], from: { col: number; row: number }, to: { col: number; row: number }): { col: number; row: number }[] {
    const idx = (c: number, r: number) => r * l.cols + c;
    const start = idx(from.col, from.row);
    const goal = idx(to.col, to.row);
    const cost = new Map<number, number>([[start, 0]]);
    const prev = new Map<number, number>();
    const queue = [start];
    for (let head = 0; head < queue.length; head++) {
        const cur = queue[head]!;
        const c = cur % l.cols;
        const r = Math.floor(cur / l.cols);
        for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
            const nc = c + dc;
            const nr = r + dr;
            if (!isFloorTile(tileAt(l, nc, nr))) continue;
            const n = idx(nc, nr);
            const total = cost.get(cur)! + (blocked[n] && n !== goal ? 100 : 1);
            if (total >= (cost.get(n) ?? Infinity)) continue;
            cost.set(n, total);
            prev.set(n, cur);
            queue.push(n);
        }
    }
    if (start !== goal && !prev.has(goal)) return [];
    const path = [to];
    for (let i = goal; i !== start; i = prev.get(i)!) path.unshift({ col: prev.get(i)! % l.cols, row: Math.floor(prev.get(i)! / l.cols) });
    return path;
}

/** The tile an agent walks to before sitting down (the free tile next to the seat), or the seat's own tile.
 *  Desk chairs sit behind the desk, so agents walk in from behind or beside the chair rather than across the desk. */
export function approachTile(l: Layout, blocked: readonly boolean[], seat: Pick<Seat, "x" | "y"> & Partial<Pick<Seat, "layer">>): { col: number; row: number } {
    const col = Math.floor(seat.x);
    const row = Math.floor(seat.y);
    const steps: readonly (readonly [number, number])[] =
        seat.layer === "behind"
            ? [[0, -2], [-1, -1], [1, -2], [-1, -2], [2, -1], [-2, -1], [2, -2], [-2, -2], [-1, 0], [2, 0], [-2, 0], [1, -1], [3, -1], [-3, -1], [3, 0], [-3, 0], [0, 1], [1, 1], [-1, 1]]
            : [[0, 0], [0, 1], [0, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]];
    for (const [dc, dr] of steps) {
        const c = col + dc;
        const r = row + dr;
        if (c >= 0 && r >= 0 && c < l.cols && r < l.rows && !blocked[r * l.cols + c] && clearLine(l, { x: c + 0.5, y: r + 0.5 }, seat)) return { col: c, row: r };
    }
    return { col, row };
}

/** Shortest walk on free tiles (4 directions), both ends included; [] when there is no way. */
export function findPath(l: Layout, blocked: readonly boolean[], from: { col: number; row: number }, to: { col: number; row: number }): { col: number; row: number }[] {
    const idx = (c: number, r: number) => r * l.cols + c;
    if (from.col === to.col && from.row === to.row) return [from];
    const prev = new Map<number, number>();
    const start = idx(from.col, from.row);
    const goal = idx(to.col, to.row);
    const queue = [start];
    prev.set(start, -1);
    while (queue.length) {
        const cur = queue.shift()!;
        if (cur === goal) break;
        const c = cur % l.cols;
        const r = Math.floor(cur / l.cols);
        for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
            const nc = c + dc;
            const nr = r + dr;
            if (nc < 0 || nr < 0 || nc >= l.cols || nr >= l.rows) continue;
            const n = idx(nc, nr);
            if (prev.has(n) || (blocked[n] && n !== goal)) continue;
            prev.set(n, cur);
            queue.push(n);
        }
    }
    if (!prev.has(goal)) return [];
    const path: { col: number; row: number }[] = [];
    for (let at = goal; at !== -1; at = prev.get(at)!) path.push({ col: at % l.cols, row: Math.floor(at / l.cols) });
    return path.reverse();
}

/** The office's active entrance door (explicit `entry: true` first, else the first door/elevator). */
export function entryDoor(l: Layout): Item | undefined {
    return l.items.find((i) => isDoorKind(i.kind) && i.entry) ?? l.items.find((i) => isDoorKind(i.kind));
}

/** Where new agents come in and leaving ones go out: the floor tile below the entry door. */
export function doorTile(l: Layout): { col: number; row: number } {
    const door = entryDoor(l);
    return door ? { col: door.col, row: door.row + FOOTPRINT[door.kind].h } : { col: 1, row: l.rows - 2 };
}

/** Exact point (tile units) on the floor right in front of the entry door (centered under a 2-wide elevator). */
export function doorFloorPoint(l: Layout): { x: number; y: number } {
    const door = entryDoor(l);
    if (!door) return { x: 1.5, y: l.rows - 1.5 };
    return { x: door.col + FOOTPRINT[door.kind].w / 2, y: door.row + FOOTPRINT[door.kind].h + 0.5 };
}

/** Point right inside an elevator cab doorway (drawn behind the sliding door panels at y = row + 2). */
export function elevatorCabPoint(door: Item): { x: number; y: number } {
    return { x: door.col + FOOTPRINT[door.kind].w / 2, y: door.row + FOOTPRINT[door.kind].h - 0.04 };
}

function grid(cols: number, rows: number, paint: (c: number, r: number) => Tile): Tile[] {
    const out: Tile[] = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) out.push(paint(c, r));
    return out;
}

/** The office every user starts with: desks on the left, a rest room on the right, the door in the top wall. */
export function defaultLayout(): Layout {
    const cols = 22;
    const rows = 15;
    const tiles = grid(cols, rows, (c, r) => {
        if (r <= 1 || r === rows - 1 || c === 0 || c === cols - 1) return WALL; // the top wall is two tiles tall
        if (c === 14 && r <= 7) return WALL; // half wall between the rooms
        if (c >= 15 && r >= 10) return FLOOR_KITCHEN;
        return c >= 14 ? FLOOR_REST : FLOOR_WORK;
    });
    let n = 0;
    const it = (kind: ItemKind, col: number, row: number): Item => ({ id: `${kind}-${n++}`, kind, col, row, ...(isDeskKind(kind) ? { chair: DEFAULT_CHAIR[kind] } : {}) });
    const items: Item[] = [
        it("window", 2, 0),
        it("shelf", 5, 0),
        it("clock", 8, 0),
        it("board", 10, 0),
        it("door", 12, 0),
        it("painting", 16, 0),
        it("window", 18, 0),
        it("desk", 2, 3),
        it("desk", 6, 3),
        it("desk", 10, 3),
        it("desk", 2, 7),
        it("desk", 6, 7),
        it("desk", 10, 7),
        it("plant", 1, 2),
        it("tallPlant", 1, 12),
        it("bin", 13, 2),
        it("sofa", 16, 4),
        it("table", 16, 5),
        it("sofa", 16, 8),
        it("plant", 15, 2),
        it("plant", 20, 2),
        it("coffee", 20, 10),
        it("plant", 15, 13),
        it("vending", 18, 10),
        it("counter", 19, 10),
        it("counter", 20, 10),
        it("pastries", 19, 10),
    ];
    return { cols, rows, tiles, items };
}

/** Free tiles where agents without a seat stand, on the floor of one area: back rows first, from the middle out.
 *  Tiles where a seated agent's chair is are skipped. */
export function standSpots(l: Layout, blocked: readonly boolean[], area: Area): { col: number; row: number }[] {
    const seatTiles = new Set(seatsOf(l).map((s) => `${Math.floor(s.x)},${Math.floor(s.y)}`));
    const inArea = (t: Tile) => (area === "work" ? t === FLOOR_WORK : t === FLOOR_REST || t === FLOOR_KITCHEN);
    const spots: { col: number; row: number }[] = [];
    for (let r = 0; r < l.rows; r++)
        for (let c = 0; c < l.cols; c++) if (inArea(tileAt(l, c, r)) && !blocked[r * l.cols + c] && !seatTiles.has(`${c},${r}`)) spots.push({ col: c, row: r });
    const mid = spots.length ? spots.reduce((s, p) => s + p.col, 0) / spots.length : 0;
    return spots.sort((a, b) => b.row - a.row || Math.abs(a.col - mid) - Math.abs(b.col - mid) || a.col - b.col);
}

/** Whether a point (tile units) is within the tiles an item covers. */
export const standsOn = (it: Item, p: { x: number; y: number }) => p.x >= it.col && p.x <= it.col + sizeOf(it).w && p.y > it.row && p.y <= itemBottom(it);

/** Bottom edge of an item in tile units (what the y-sort uses). Wall items sit at the top of the room. */
export const itemBottom = (it: Item) => it.row + sizeOf(it).h;
