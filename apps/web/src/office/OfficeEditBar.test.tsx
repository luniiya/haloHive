import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { categoriesFor, OfficeEditBar } from "./OfficeEditBar";
import { defaultLayout } from "./officeModel";
import { listOfficePacks, officeFor, registerOfficePack } from "./packs";
import type { StyleKit } from "./styles/types";

const fakeCanvas = (tag: string) => ({ toDataURL: () => `data:image/png;base64,${tag}` }) as unknown as HTMLCanvasElement;
const fakeKit: StyleKit = {
    floor: (kind) => ({ img: fakeCanvas(`floor-${kind}`), w: 16, h: 16 }),
    wall: () => ({ img: fakeCanvas("wall"), w: 16, h: 32 }),
    glassWall: () => ({ img: fakeCanvas("glass"), w: 16, h: 32 }),
    item: (it) => ({ img: fakeCanvas(it.kind), w: 32, h: 32 }),
    chair: (kind) => ({ img: fakeCanvas(`chair-${kind}`), w: 24, h: 24 }),
};

describe("OfficeEditBar", () => {
    it("renders the 2xN category preview grid with sprites from each category set", () => {
        const html = renderToStaticMarkup(
            <OfficeEditBar
                layout={defaultLayout()}
                kit={fakeKit}
                scheme="dark"
                styleId="pixel-agents"
                onStyle={vi.fn()}
                tool={{ kind: "move" }}
                onTool={vi.fn()}
                selected={null}
                onEdit={vi.fn()}
                canUndo={false}
                onUndo={vi.fn()}
                problems={[]}
                saving={false}
                onCancel={vi.fn()}
                onSave={vi.fn()}
            />,
        );
        expect(html).toContain('class="office-cats"');
        expect(html).toContain('data-testid="office-cat-floors"');
        expect(html).toContain('data-testid="office-cat-walls"');
        expect(html).toContain('data-testid="office-cat-work"');
        expect(html).toContain('data-testid="office-cat-chairs"');
        expect(html).toContain('data-testid="office-cat-lounge"');
        expect(html).toContain('data-testid="office-cat-decor"');
        expect(html).toContain('data-testid="office-cat-style"');
        // every category tile renders an art preview from its own set
        expect(html).toContain("data:image/png;base64,floor-2");
        expect(html).toContain("data:image/png;base64,wall");
        expect(html).toContain("data:image/png;base64,desk");
        expect(html).toContain("data:image/png;base64,chair-swivel");
        expect(html).toContain("data:image/png;base64,sofa");
        expect(html).toContain("data:image/png;base64,plant");
    });

    it("offers every registered office, and the extra furniture of the one in use", () => {
        const pack = (i: number) => ({ id: `test-${i}`, name: `Test ${i}`, catalogExtensions: [{ id: "crystal", name: "Crystal", like: "plant" as const, sprite: () => null }] });
        const remove = [0, 1, 2, 3, 4].map((i) => registerOfficePack(pack(i)));
        const cards = (styleId: string) => Object.fromEntries(categoriesFor(officeFor(styleId), listOfficePacks()).map((c) => [c.id, c.cards]));
        expect(cards("test-3").style).toEqual(["pastel", "pixel-agents", "test-0", "test-1", "test-2", "test-3", "test-4"].map((style) => ({ style })));
        expect(cards("test-3").extras).toEqual([{ item: "plant", skin: "test-3/crystal", name: "Crystal" }]);
        expect(cards("pastel").extras).toBeUndefined();
        remove.forEach((r) => r());
        expect(cards("test-3").style).toHaveLength(2);
        expect(cards("test-3").extras).toBeUndefined();
    });
});
