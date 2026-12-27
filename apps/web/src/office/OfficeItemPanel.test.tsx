import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { OfficeItemPanel } from "./OfficeItemPanel";
import type { Item } from "./officeModel";

describe("OfficeItemPanel", () => {
    it("shows what the item is, its size and where it goes", () => {
        const sofa: Item = { id: "sofa-1", kind: "sofa", col: 3, row: 4 };
        const html = renderToStaticMarkup(<OfficeItemPanel item={sofa} mode="view" onClose={vi.fn()} />);
        expect(html).toContain("Sofa");
        expect(html).toContain("2 × 1 tiles");
        expect(html).toContain("The floor");
        expect(html).not.toContain('data-testid="office-item-remove"');
    });

    it("offers remove in edit mode", () => {
        const clock: Item = { id: "clock-1", kind: "clock", col: 3, row: 0 };
        const html = renderToStaticMarkup(<OfficeItemPanel item={clock} mode="edit" onRemove={vi.fn()} onClose={vi.fn()} />);
        expect(html).toContain("A wall");
        expect(html).toContain('data-testid="office-item-remove"');
    });

    it("offers rotate only when the item can turn", () => {
        const pane: Item = { id: "p", kind: "partition", col: 3, row: 4 };
        expect(renderToStaticMarkup(<OfficeItemPanel item={pane} mode="edit" onRotate={vi.fn()} onClose={vi.fn()} />)).toContain('data-testid="office-item-rotate"');
        expect(renderToStaticMarkup(<OfficeItemPanel item={pane} mode="edit" onClose={vi.fn()} />)).not.toContain('data-testid="office-item-rotate"');
    });

    it("lets a counter change its cabinets", () => {
        const counter: Item = { id: "c", kind: "counter", col: 3, row: 4, finish: "oak" };
        const html = renderToStaticMarkup(<OfficeItemPanel item={counter} mode="edit" onFinish={vi.fn()} onClose={vi.fn()} />);
        expect(html).toMatch(/aria-checked="true"[^>]*office-item-finish-oak/);
        const mugs: Item = { id: "m", kind: "mugs", col: 3, row: 4 };
        expect(renderToStaticMarkup(<OfficeItemPanel item={mugs} mode="edit" onFinish={vi.fn()} onClose={vi.fn()} />)).not.toContain("office-item-finish");
    });
});
