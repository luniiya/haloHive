import { describe, expect, it, vi } from "vitest";

import pastel from "./offices/pastel";
import pixelAgents from "./offices/pixelAgents";
import { OfficePackRegistry } from "./registry";

const registry = () => new OfficePackRegistry(pastel);

describe("OfficePackRegistry", () => {
    it("lists any number of packs in the order they came", () => {
        const r = registry();
        for (let i = 0; i < 25; i++) r.register({ id: `pack-${i}`, name: `Pack ${i}` });
        expect(r.list().map((p) => p.id)).toEqual(["pastel", ...Array.from({ length: 25 }, (_, i) => `pack-${i}`)]);
        expect(r.get("pack-7")?.name).toBe("Pack 7");
        expect(r.get("nope")).toBeUndefined();
        expect(r.get(null)).toBeUndefined();
    });

    it("takes packs out again, by id or with the returned function", () => {
        const r = registry();
        const remove = r.register({ id: "a", name: "A" });
        r.register({ id: "b", name: "B" });
        remove();
        expect(r.unregister("b")).toBe(true);
        expect(r.unregister("b")).toBe(false);
        expect(r.list()).toEqual([pastel]);
    });

    it("does not take out a pack that has replaced the first one", () => {
        const r = registry();
        const removeOld = r.register({ id: "a", name: "Old" });
        r.register({ id: "a", name: "New" }, { replace: true });
        removeOld();
        expect(r.get("a")?.name).toBe("New");
    });

    it("refuses ids that are taken, also as an alias, and malformed ones", () => {
        const r = registry();
        r.register(pixelAgents);
        expect(() => r.register({ id: "pixel-agents", name: "x" })).toThrow("already registered");
        expect(() => r.register({ id: "x", name: "x", aliases: ["pixelAgents"] })).toThrow("already registered");
        for (const id of ["", "Upper", "a b", "-a", "a/b", "x".repeat(49)]) expect(() => r.register({ id, name: "x" })).toThrow("not a valid id");
        expect(r.list()).toHaveLength(2);
    });

    it("never loses or replaces the default office", () => {
        const r = registry();
        expect(r.unregister("pastel")).toBe(false);
        expect(() => r.register({ id: "pastel", name: "Mine" }, { replace: true })).toThrow("already registered");
        expect(r.get("pastel")).toBe(pastel);
    });

    it("tells subscribers, and keeps the same list until something changes", () => {
        const r = registry();
        const heard = vi.fn();
        const stop = r.subscribe(heard);
        const before = r.list();
        expect(r.list()).toBe(before);
        r.register({ id: "a", name: "A" });
        expect(r.list()).not.toBe(before);
        r.unregister("a");
        r.unregister("a");
        expect(heard).toHaveBeenCalledTimes(2);
        stop();
        r.register({ id: "a", name: "A" });
        expect(heard).toHaveBeenCalledTimes(2);
    });
});
