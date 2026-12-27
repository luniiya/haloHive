import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { defaultLayout, type Layout } from "../officeModel";
import pixelAgents from "./offices/pixelAgents";
import { isSpriteKey, MAX_PACK_CHARS, PACK_FORMAT, PACK_KIND, packFile, packTemplate, readPack, readPackText } from "./packFileModel";
import type { OfficePack } from "./types";

const PNG = "data:image/png;base64,iVBORw0KGgo=";
const file = (extra: object = {}) => ({ kind: PACK_KIND, format: PACK_FORMAT, id: "mine", name: "Mine", ...extra });
const errorsOf = (extra: object) => {
    const read = readPack(file(extra));
    return read.ok ? [] : read.errors;
};

describe("reading an office pack file", () => {
    it("needs only an id and a name", () => {
        expect(readPack(file())).toEqual({ ok: true, pack: { id: "mine", name: "Mine" } });
    });

    it("reads every field and survives being written and read again", () => {
        const all = file({
            description: "d",
            author: "a",
            version: "1",
            previewColor: "#ABCDEF",
            base: "pixel-agents",
            supportsDayNight: false,
            palette: { wall: "#112233", lighting: "#11223344" },
            nightPalette: { ink: "#445566" },
            sprites: { "item:sofa@1": PNG, "tile:wall": PNG, "character:claude@work": PNG, "chair:mesh": PNG },
            catalogExtensions: [{ id: "crystal", name: "Crystal", like: "plant", sprite: PNG }],
            defaultLayout: defaultLayout(),
            backdrop: { colors: ["#000000", "#ffffff"], nightColors: ["#000000"], stars: "#ffffff80", grid: "#111111" },
            ground: "none",
        });
        const read = readPack(all);
        if (!read.ok) throw new Error(read.errors.join("\n"));
        expect(read.pack).toMatchObject({ previewColor: "#abcdef", base: "pixel-agents", supportsDayNight: false, ground: "none" });
        expect(Object.keys(packFile(read.pack)).sort()).toEqual(Object.keys(all).sort());
        expect(readPackText(JSON.stringify(packFile(read.pack)))).toEqual(read);
    });

    it("reads the example in the docs", () => {
        const doc = readFileSync(new URL("../../../../../docs/office-packs.md", import.meta.url), "utf8");
        const json = /```json\n([\s\S]*?)```/.exec(doc)![1]!;
        expect(readPackText(json)).toMatchObject({ ok: true, pack: { id: "nebula" } });
    });

    it("says what is wrong and where, all at once", () => {
        const errors = errorsOf({ id: "Bad Id", name: "", palette: { wall: "red", wals: "#000000" }, sprites: { "item:spaceship": PNG }, ground: "sea" });
        for (const path of ["id:", "name:", "palette.wall:", "palette.wals:", 'sprites["item:spaceship"]:', "ground:"]) expect(errors.some((e) => e.startsWith(path)), path).toBe(true);
    });

    it.each([
        ["an unknown field", { colour: "#000000" }, "colour:"],
        ["a pack based on itself", { base: "mine" }, "base:"],
        ["a yes/no that is text", { supportsDayNight: "no" }, "supportsDayNight:"],
        ["an empty backdrop", { backdrop: {} }, "backdrop.colors:"],
        ["a backdrop without colors in its list", { backdrop: { colors: [] } }, "backdrop.colors:"],
        ["an alpha where it has no meaning", { palette: { wall: "#00000080" } }, "palette.wall:"],
        ["a catalog item like nothing we know", { catalogExtensions: [{ id: "a", name: "A", like: "boat", sprite: PNG }] }, "catalogExtensions[0].like:"],
        ["a catalog id used twice", { catalogExtensions: ["A", "B"].map((name) => ({ id: "a", name, like: "plant", sprite: PNG })) }, "catalogExtensions[1].id:"],
        ["a broken layout", { defaultLayout: { cols: 3 } }, "defaultLayout:"],
    ])("refuses %s", (_, extra, path) => {
        expect(errorsOf(extra).map((e) => e.slice(0, path.length))).toContain(path);
    });

    it("only takes embedded PNG and WebP images", () => {
        for (const src of ["https://example.com/a.png", "/a.png", "data:image/svg+xml;base64,PHN2Zz4=", "data:text/html;base64,AAAA", 'data:image/png;base64,AA"onerror', 7]) expect(errorsOf({ sprites: { "item:sofa": src } }), String(src)).toHaveLength(1);
        expect(errorsOf({ sprites: { "item:sofa": "data:image/webp;base64,UklGRg==" } })).toEqual([]);
    });

    it("refuses files that are something else, broken or huge", () => {
        for (const raw of [null, [], 3, {}, { kind: "halohive-office" }]) expect(readPack(raw)).toMatchObject({ ok: false });
        expect(readPack({ ...file(), format: 2 })).toEqual({ ok: false, errors: ["format: must be 1"] });
        expect(readPackText("{")).toMatchObject({ ok: false });
        expect(readPackText(" ".repeat(MAX_PACK_CHARS + 1))).toMatchObject({ ok: false });
    });

    it("knows the sprite keys", () => {
        for (const key of ["tile:work", "tile:glass", "item:sofa", "item:sofa@3", "chair:mesh", "character:claude", "character:my-agent@sleep"]) expect(isSpriteKey(key), key).toBe(true);
        for (const key of ["sofa", "tile:roof", "item:sofa@4", "chair:nope", "character:claude@dance", "item:toString", "tile:wall@1"]) expect(isSpriteKey(key), key).toBe(false);
    });
});

describe("exporting the current office", () => {
    const withProject = (): Layout => {
        const l = defaultLayout();
        return { ...l, items: l.items.map((it) => (it.kind === "desk" ? { ...it, project: "machine-1:/home/user/secret" } : it)) };
    };

    it("gives a pack that imports, builds on the office and carries no project", () => {
        const text = packTemplate(pixelAgents, withProject(), false);
        expect(text).not.toContain("secret");
        const read = readPackText(text);
        expect(read).toMatchObject({ ok: true, pack: { id: "my-pixel-agents", name: "My Pixel Agents", base: "pixel-agents", palette: pixelAgents.palette } });
        expect(read.ok && read.pack.defaultLayout?.items.length).toBe(defaultLayout().items.length);
    });

    it("copies an imported pack whole, without its author", () => {
        const pack: OfficePack = { id: "neon", name: "Neon", author: "Somebody", sprites: { "item:sofa": PNG }, base: "pixel-agents" };
        const read = readPackText(packTemplate(pack, defaultLayout(), true));
        expect(read).toMatchObject({ ok: true, pack: { id: "my-neon", base: "pixel-agents", sprites: pack.sprites } });
        expect(read.ok && read.pack.author).toBeUndefined();
        expect(JSON.parse(packTemplate({ ...pack, id: "my-neon", name: "My Neon" }, defaultLayout(), true))).toMatchObject({ id: "my-neon", name: "My Neon" });
    });

    it("drops projects from a pack someone else made too", () => {
        const read = readPack(file({ defaultLayout: withProject() }));
        expect(JSON.stringify(read)).not.toContain("secret");
    });
});
