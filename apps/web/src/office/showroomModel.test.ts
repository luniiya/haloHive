import { describe, expect, it } from "vitest";
import { fits, ITEM_KINDS } from "./editorModel";
import { CHAIR_KINDS } from "./officeModel";
import { showroomScene } from "./showroomModel";

const { layout } = showroomScene();

describe("test room", () => {
    it("holds every kind of furniture and every chair", () => {
        expect(ITEM_KINDS.filter((kind) => !layout.items.some((it) => it.kind === kind))).toEqual([]);
        expect(CHAIR_KINDS.filter((chair) => !layout.items.some((it) => it.chair === chair))).toEqual([]);
    });

    it("places everything where the editor would allow it", () => {
        expect(layout.items.filter((it) => !fits(layout, it.kind, it.col, it.row, it.id, it.rot)).map((it) => it.id)).toEqual([]);
    });
});
