// Which sides of a kitchen counter run on into the next one, so a row (or a block) of them is drawn as one piece.

import { layerOf, sizeOf, type Item } from "./officeModel";

type Placement = Pick<Item, "kind" | "col" | "row" | "id">;
export type CounterEdges = { left: boolean; right: boolean; above: boolean; below: boolean };

/** Counters, the two-tile cafe counter, and an appliance (it always has a counter under it). */
const isRun = (it: Placement) => it.kind === "counter" || it.kind === "snackTable" || layerOf(it.kind) === "counter";

export function counterEdges(item: Placement, items: readonly Placement[], movingId?: string): CounterEdges {
    const others = items.filter((o) => o.id !== item.id && o.id !== movingId && isRun(o));
    const at = (col: number, row: number, kind?: Item["kind"]) => others.some((o) => o.row === row && col >= o.col && col < o.col + sizeOf(o).w && (!kind || o.kind === kind));
    // only plain counters run on front to back: the cafe counter keeps its front
    const deep = item.kind === "counter";
    return {
        left: at(item.col - 1, item.row),
        right: at(item.col + sizeOf(item).w, item.row),
        above: deep && at(item.col, item.row - 1, "counter"),
        below: deep && at(item.col, item.row + 1, "counter"),
    };
}
