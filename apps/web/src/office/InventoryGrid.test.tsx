import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { InventoryGrid } from "./InventoryGrid";
import type { Bag } from "./inventoryModel";

const bag = (over: Partial<Bag> = {}): Bag => ({ counts: { duck: 3, espresso: 1 }, held: null, got: {}, at: 0, ...over });
const slot = (html: string, item: string) => html.match(new RegExp(`<button[^>]*inventory-${item}".*?</button>`))![0];

describe("InventoryGrid", () => {
    it("has a slot per item, with a count on what is owned and the rest disabled", () => {
        const html = renderToStaticMarkup(<InventoryGrid bag={bag()} onToggle={vi.fn()} />);
        expect(html.match(/<button/g)).toHaveLength(10);
        expect(slot(html, "duck")).toContain("×3");
        expect(slot(html, "duck")).not.toContain("disabled");
        expect(slot(html, "crown")).toContain("disabled");
        expect(slot(html, "crown")).not.toContain("×");
        expect(html).toContain("Tap an item to equip it.");
    });

    it("marks and names the equipped item", () => {
        const html = renderToStaticMarkup(<InventoryGrid bag={bag({ held: "duck" })} onToggle={vi.fn()} />);
        expect(html.match(/aria-pressed="true"/g)).toHaveLength(1);
        expect(slot(html, "duck")).toContain('aria-pressed="true"');
        expect(html).toContain("Equipped: Rubber duck");
    });
});
