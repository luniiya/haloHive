import { expect, it } from "vitest";
import { counterEdges } from "./counterModel";
import type { ItemKind } from "./officeModel";

const item = (kind: ItemKind, col: number, row = 3) => ({ kind, col, row, id: `${kind}-${col}-${row}` });
const none = { left: false, right: false, above: false, below: false };

it("joins a row of counters and the two-tile cafe counter in any placement order", () => {
    const row = [item("counter", 1), item("snackTable", 2), item("counter", 4)];
    expect(row.map((i) => counterEdges(i, [...row].reverse()))).toEqual([
        { ...none, right: true }, { ...none, left: true, right: true }, { ...none, left: true },
    ]);
});

it("joins counters front to back, but the cafe counter keeps its front", () => {
    const block = [item("counter", 1, 3), item("counter", 1, 4), item("snackTable", 1, 5)];
    expect(block.map((i) => counterEdges(i, block))).toEqual([{ ...none, below: true }, { ...none, above: true }, none]);
});

it("leaves ends open next to gaps, tall machines and a counter being moved", () => {
    for (const kind of ["fridge", "vending"] as const) {
        const items = [item(kind, 1), item("counter", 2), item("counter", 3), item("counter", 5)];
        expect(counterEdges(items[1]!, items, "counter-3-3")).toEqual(none);
    }
});
