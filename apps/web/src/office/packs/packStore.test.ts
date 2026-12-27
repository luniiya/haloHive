import { afterEach, describe, expect, it, vi } from "vitest";

import pastel from "./offices/pastel";
import pixelAgents from "./offices/pixelAgents";
import { packFile } from "./packFileModel";
import { importPack, isImported, loadImportedPacks, PACKS_KEY, removeImportedPack, type PackStorage } from "./packStore";
import { OfficePackRegistry } from "./registry";
import type { OfficePack } from "./types";

const PNG = "data:image/png;base64,iVBORw0KGgo=";
const imageOk = async () => undefined;
const text = (pack: Partial<OfficePack> & { id: string }) => JSON.stringify(packFile({ name: pack.id, ...pack }));

function setup(stored?: string) {
    const data = new Map(stored === undefined ? [] : [[PACKS_KEY, stored]]);
    const storage: PackStorage = { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
    const start = () => {
        const r = new OfficePackRegistry(pastel);
        r.register(pixelAgents);
        loadImportedPacks(r, storage);
        return r;
    };
    return { data, storage, start, registry: start() };
}
const ids = (r: OfficePackRegistry) => r.list().map((p) => p.id);

afterEach(() => vi.restoreAllMocks());

describe("imported office packs", () => {
    it("are there again on the next visit, however many", async () => {
        const s = setup();
        for (let i = 0; i < 12; i++) expect(await importPack(s.registry, text({ id: `p${i}`, palette: { wall: "#112233" } }), s.storage, imageOk)).toMatchObject({ ok: true });
        const next = s.start();
        expect(ids(next)).toEqual(ids(s.registry));
        expect(ids(next)).toHaveLength(14);
        expect(next.get("p3")).toEqual({ id: "p3", name: "p3", palette: { wall: "#112233" } });
        expect(isImported(next.get("p3")!)).toBe(true);
        expect(isImported(pastel)).toBe(false);
    });

    it("replace an earlier import with the same id", async () => {
        const s = setup();
        await importPack(s.registry, text({ id: "a", name: "One" }), s.storage, imageOk);
        await importPack(s.registry, text({ id: "a", name: "Two" }), s.storage, imageOk);
        expect(s.registry.get("a")?.name).toBe("Two");
        expect(JSON.parse(s.data.get(PACKS_KEY)!)).toHaveLength(1);
    });

    it("can be removed for good; built-in ones can't", async () => {
        const s = setup();
        await importPack(s.registry, text({ id: "a" }), s.storage, imageOk);
        expect(removeImportedPack(s.registry, "a", s.storage)).toBe(true);
        expect(removeImportedPack(s.registry, "a", s.storage)).toBe(false);
        expect(removeImportedPack(s.registry, "pixel-agents", s.storage)).toBe(false);
        expect(ids(s.start())).toEqual(["pastel", "pixel-agents"]);
    });

    it("can't take a built-in id or alias, or build on a pack that isn't there", async () => {
        const s = setup();
        for (const id of ["pastel", "pixel-agents"]) expect(await importPack(s.registry, text({ id }), s.storage, imageOk)).toMatchObject({ ok: false, reason: "invalid" });
        expect(await importPack(s.registry, text({ id: "a", base: "gone" }), s.storage, imageOk)).toEqual({ ok: false, reason: "invalid", errors: ['base: there is no office pack "gone" here'] });
        expect(s.data.size).toBe(0);
    });

    it("are refused when an image can't be used", async () => {
        const s = setup();
        const check = vi.fn().mockRejectedValueOnce(new Error("must be at most 256x256 pixels (it is 900x900)")).mockRejectedValueOnce(new Error("decode"));
        const pack = text({ id: "a", sprites: { "item:sofa": PNG }, catalogExtensions: [{ id: "c", name: "C", like: "plant", sprite: PNG }] });
        expect(await importPack(s.registry, pack, s.storage, check)).toEqual({
            ok: false,
            reason: "invalid",
            errors: ['sprites["item:sofa"]: must be at most 256x256 pixels (it is 900x900)', "catalogExtensions[0].sprite: is not a readable image"],
        });
        expect(s.registry.get("a")).toBeUndefined();
    });

    it("say so when the browser won't keep them, and change nothing", async () => {
        const s = setup();
        const full: PackStorage = {
            getItem: () => null,
            setItem: () => {
                throw new Error("QuotaExceededError");
            },
        };
        for (const storage of [full, null]) expect(await importPack(s.registry, text({ id: "a" }), storage, imageOk)).toMatchObject({ ok: false, reason: "storage" });
        expect(s.registry.get("a")).toBeUndefined();
    });

    it("skip what is broken in storage without losing the rest", () => {
        const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
        const good = packFile({ id: "good", name: "Good" });
        expect(ids(setup(JSON.stringify([null, { id: "x" }, packFile({ id: "pastel", name: "P" }), good])).registry)).toEqual(["pastel", "pixel-agents", "good"]);
        expect(warn).toHaveBeenCalledTimes(3);
        for (const junk of ["{", "7", "{}"]) expect(ids(setup(junk).registry)).toEqual(["pastel", "pixel-agents"]);
    });
});
