import { describe, expect, it, vi } from "vitest";

import { defaultLayout } from "../officeModel";
import type { StyleKit } from "../styles/types";
import pastel from "./offices/pastel";
import pixelAgents from "./offices/pixelAgents";
import { getOfficePack, listOfficePacks, officeFor } from "./index";
import { OfficePackRegistry } from "./registry";
import { resolveOffice } from "./resolve";
import { GROUNDS } from "./scenes";
import type { OfficePack } from "./types";

function office(pack: OfficePack, ...others: OfficePack[]) {
    const r = new OfficePackRegistry(pastel);
    for (const p of [pixelAgents, ...others, pack]) r.register(p);
    return resolveOffice(r, pack.id);
}

describe("built-in offices", () => {
    it("are registered like any other pack, the default one first", () => {
        expect(listOfficePacks()).toEqual([pastel, pixelAgents]);
    });

    it("open for every id saved before packs existed", () => {
        expect(officeFor("pastel").pack).toBe(pastel);
        expect(officeFor("pixel-agents").pack).toBe(pixelAgents);
        expect(officeFor("pixelAgents")).toBe(officeFor("pixel-agents"));
        expect(getOfficePack("pixelAgents")).toBe(pixelAgents);
    });

    it("give the default office for no id or an unknown one", () => {
        for (const id of [null, undefined, "", "not-on-this-device"]) expect(officeFor(id).pack).toBe(pastel);
    });

    it("keep their own tokens and surroundings", () => {
        expect(officeFor("pastel").tokens).toEqual(pastel.tokens);
        expect(officeFor("pixel-agents").tokens).toEqual(pixelAgents.tokens);
        expect(officeFor("pastel").outside).toEqual({ scene: pastel.scene, ground: GROUNDS.cloud, backdrop: null });
        expect(officeFor("pixel-agents").outside).toEqual({ scene: pixelAgents.scene, ground: GROUNDS.tower, backdrop: null });
        expect(officeFor("pixel-agents").lighting).toEqual({ light: null, dark: null });
    });
});

describe("resolveOffice", () => {
    it("fills everything a bare pack leaves out from the default office", async () => {
        const o = office({ id: "bare", name: "Bare" });
        expect(o).toMatchObject({ id: "bare", dayNight: true, tokens: pastel.tokens, catalog: [], defaultLayout: null });
        expect(o.outside).toEqual(officeFor("pastel").outside);
    });

    it("builds on the pack named as base, over several steps", () => {
        const middle: OfficePack = { id: "middle", name: "M", base: "pixel-agents", palette: { bubble: "#111111", lighting: "#ff0000" }, supportsDayNight: false, defaultLayout: defaultLayout(), catalogExtensions: [{ id: "a", name: "A", like: "plant", sprite: "" }] };
        const o = office({ id: "top", name: "T", base: "middle", palette: { ink: "#222222" }, catalogExtensions: [{ id: "b", name: "B", like: "sofa", sprite: "" }] }, middle);
        expect(o.tokens.light).toMatchObject({ bubble: "#111111", ink: "#222222", bubbleShape: "square" });
        expect(o.lighting.light).toBe("#ff00001f");
        expect(o.dayNight).toBe(false);
        expect(o.defaultLayout).toBe(middle.defaultLayout);
        expect(o.outside.scene).toBe(pixelAgents.scene);
        expect(o.catalog.map((e) => e.skin)).toEqual(["middle/a", "top/b"]);
    });

    it("survives a missing base and packs based on each other", () => {
        expect(office({ id: "a", name: "A", base: "gone" }).tokens).toEqual(pastel.tokens);
        expect(office({ id: "a", name: "A", base: "b" }, { id: "b", name: "B", base: "a", ground: "none" }).outside.ground).toBeNull();
        expect(office({ id: "a", name: "A", base: "a" }).tokens).toEqual(pastel.tokens);
    });

    it("takes a ground and a backdrop as data, as code or as a palette color", () => {
        const paint = vi.fn();
        expect(office({ id: "a", name: "A", backdrop: paint, ground: "tower" }).outside).toMatchObject({ backdrop: paint, ground: GROUNDS.tower });
        expect(office({ id: "a", name: "A", backdrop: { colors: ["#000000"] } }).outside.backdrop).toBeTypeOf("function");
        expect(office({ id: "a", name: "A", palette: { backdrop: "#000000" } }).outside.backdrop).toBeTypeOf("function");
        // its own sky wins over the backdrop of what it builds on
        const dark: OfficePack = { id: "dark", name: "D", backdrop: paint };
        expect(office({ id: "a", name: "A", base: "dark" }, dark).outside.backdrop).toBe(paint);
        expect(office({ id: "a", name: "A", base: "dark", scene: pixelAgents.scene }, dark).outside.backdrop).toBeNull();
    });

    it("builds art once per scheme, only the day art without a night, and tries again after a failure", async () => {
        const kit = {} as StyleKit;
        const load = vi.fn(async () => kit);
        const o = office({ id: "a", name: "A", kit: load });
        expect(await o.load("light")).toBe(kit);
        await o.load("light");
        await o.load("dark");
        expect(load.mock.calls).toEqual([["light"], ["dark"]]);

        const day = vi.fn(async () => kit);
        await office({ id: "a", name: "A", kit: day, supportsDayNight: false }).load("dark");
        expect(day.mock.calls).toEqual([["light"]]);

        const flaky = vi.fn(async () => kit).mockRejectedValueOnce(new Error("offline"));
        const f = office({ id: "a", name: "A", kit: flaky });
        await expect(f.load("light")).rejects.toThrow("offline");
        expect(await f.load("light")).toBe(kit);
    });

    it("gives the same office until the registry changes", () => {
        const r = new OfficePackRegistry(pastel);
        const first = resolveOffice(r, "pastel");
        expect(resolveOffice(r, "unknown")).toBe(first);
        r.register({ id: "a", name: "A" });
        expect(resolveOffice(r, "pastel")).not.toBe(first);
    });
});
