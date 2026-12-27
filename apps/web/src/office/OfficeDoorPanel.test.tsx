import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { OfficeDoorPanel } from "./OfficeDoorPanel";
import type { Item } from "./officeModel";

describe("OfficeDoorPanel", () => {
    it("shows the active entry badge for the current entry elevator", () => {
        const elev: Item = { id: "elevator-1", kind: "elevator", col: 10, row: 0, entry: true };
        const html = renderToStaticMarkup(<OfficeDoorPanel door={elev} isEntry mode="view" onSetEntry={vi.fn()} onClose={vi.fn()} />);
        expect(html).toContain('data-testid="office-door-panel"');
        expect(html).toContain("Elevator");
        expect(html).toContain('data-testid="office-door-is-entry"');
        expect(html).not.toContain('data-testid="office-door-set-entry"');
    });

    it("offers to promote a non-entry door and remove it in edit mode when allowed", () => {
        const door: Item = { id: "door-2", kind: "door", col: 6, row: 0 };
        const html = renderToStaticMarkup(<OfficeDoorPanel door={door} isEntry={false} mode="edit" canRemove onSetEntry={vi.fn()} onRemove={vi.fn()} onClose={vi.fn()} />);
        expect(html).toContain("Door");
        expect(html).toContain('data-testid="office-door-set-entry"');
        expect(html).toContain('data-testid="office-door-remove"');
    });

    it("hides remove when it is the last door", () => {
        const door: Item = { id: "door-1", kind: "door", col: 12, row: 0, entry: true };
        const html = renderToStaticMarkup(<OfficeDoorPanel door={door} isEntry mode="edit" canRemove={false} onSetEntry={vi.fn()} onRemove={vi.fn()} onClose={vi.fn()} />);
        expect(html).not.toContain('data-testid="office-door-remove"');
    });
});
