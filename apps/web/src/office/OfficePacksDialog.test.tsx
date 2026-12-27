import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { defaultLayout } from "./officeModel";
import { OfficePacksDialog } from "./OfficePacksDialog";
import { importOfficePack, removeOfficePack } from "./packs";
import { packFile } from "./packs/packFileModel";

const render = () => renderToStaticMarkup(<OfficePacksDialog layout={defaultLayout()} styleId="pastel" onStyle={vi.fn()} onClose={vi.fn()} />);

afterEach(() => vi.unstubAllGlobals());

describe("OfficePacksDialog", () => {
    it("lists imported packs to remove, not the built-in ones", async () => {
        const kept = new Map<string, string>();
        vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v) });
        expect(render()).toContain("No imported packs yet.");
        expect(await importOfficePack(JSON.stringify(packFile({ id: "mint", name: "Mint", version: "1.2", previewColor: "#c8f2dc" })))).toMatchObject({ ok: true });
        const html = render();
        expect(html).toContain('data-testid="office-pack-remove-mint"');
        expect(html).toContain("#c8f2dc");
        expect(html).not.toContain("office-pack-remove-pastel");
        expect(html).toContain('data-testid="office-pack-import"');
        expect(html).toContain('data-testid="office-pack-export"');
        removeOfficePack("mint");
        expect(render()).toContain("No imported packs yet.");
    });
});
