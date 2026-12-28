import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CHAIR_KINDS, DESK_KINDS, type ChairKind, type DeskKind } from "../officeModel";
import { loadPastelKit } from "./pastel";
import { loadPixelAgentsKit } from "./pixelAgents";

/** A canvas nobody looks at: the kits only need to be able to paint. */
const fakeCanvas = () => {
    const g = new Proxy({} as Record<string, unknown>, {
        get: (own, key: string) => own[key] ?? (key === "getImageData" ? (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }) : () => undefined),
    });
    return { width: 0, height: 0, getContext: () => g };
};
class LoadedImage {
    onload = () => undefined;
    width = 16;
    height = 16;
    set src(_: string) {
        queueMicrotask(() => this.onload());
    }
}
beforeEach(() => {
    vi.stubGlobal("document", { createElement: fakeCanvas });
    vi.stubGlobal("Image", LoadedImage);
});
afterEach(() => void vi.unstubAllGlobals());

describe.each([["pastel", loadPastelKit], ["pixel agents", loadPixelAgentsKit]])("desks and chairs (%s)", (_name, load) => {
    it.each(["light", "dark"] as const)("keeps the chair out of every desk's own art (%s)", async (scheme) => {
        const kit = await load(scheme);
        const draw = (kind: DeskKind, chair: ChairKind | null) => kit.item({ id: "d", kind, col: 0, row: 0, chair })!;
        for (const kind of DESK_KINDS) {
            const bare = draw(kind, null);
            expect(bare.back, `${kind} without a chair`).toBeUndefined();
            const backs = CHAIR_KINDS.map((chair) => {
                const desk = draw(kind, chair);
                expect(desk.img, `${kind} with ${chair}`).toBe(bare.img);
                return desk.back?.img;
            });
            expect(backs).not.toContain(undefined);
            expect(new Set(backs).size, kind).toBe(CHAIR_KINDS.length);
        }
    });
});
