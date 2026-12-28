import { describe, expect, it } from "vitest";

import { modelTags, pinRecent, recentModels, customModelOf, filterModels, readCustomModel, showModelSearch } from "./modelPickerModel";

const models = [
    { id: "default", name: "Default (recommended)", description: "Opus 5.5 for most work" },
    { id: "claude-sonnet-5-5", name: "Sonnet 5.5", description: "Fast everyday model" },
    { id: "claude-haiku-5-5", name: "Haiku 5.5" },
];

describe("filterModels", () => {
    it("returns everything for a blank query", () => {
        expect(filterModels(models, "  ")).toEqual(models);
    });
    it("matches name, id and description, case-insensitive", () => {
        expect(filterModels(models, "SONNET").map((m) => m.id)).toEqual(["claude-sonnet-5-5"]);
        expect(filterModels(models, "haiku-5").map((m) => m.id)).toEqual(["claude-haiku-5-5"]);
        expect(filterModels(models, "opus").map((m) => m.id)).toEqual(["default"]);
    });
    it("needs every word to match", () => {
        expect(filterModels(models, "fast sonnet").map((m) => m.id)).toEqual(["claude-sonnet-5-5"]);
        expect(filterModels(models, "fast haiku")).toEqual([]);
    });
});

describe("showModelSearch", () => {
    it("shows from 10 models", () => {
        expect(showModelSearch(models)).toBe(false);
        expect(showModelSearch(Array.from({ length: 10 }, (_, i) => ({ id: `m${i}`, name: `M${i}` })))).toBe(true);
    });
});

describe("customModelOf", () => {
    it("is null for a listed model or nothing chosen", () => {
        expect(customModelOf(models, "claude-haiku-5-5")).toBeNull();
        expect(customModelOf(models, null)).toBeNull();
        expect(customModelOf(models, " ")).toBeNull();
    });
    it("returns an unlisted id", () => {
        expect(customModelOf(models, "claude-opus-4-1")).toBe("claude-opus-4-1");
    });
});

describe("readCustomModel", () => {
    it("trims and rejects blanks", () => {
        expect(readCustomModel("  claude-x ")).toBe("claude-x");
        expect(readCustomModel("   ")).toBeNull();
    });
});

describe("large provider catalogs", () => {
    const flash = { id: "opencode/deepseek-v4.1-flash-free", name: "Flash" };
    const routed = { id: "openrouter/deepseek/deepseek-v4.1-flash", name: "Fast" };
    const catalog = [...Array.from({ length: 403 }, (_, i) => ({ id: String(i), name: "Other" })), flash, routed];

    it("matches words across provider, label and nested id", () => {
        expect(filterModels(catalog, "DEEPSEEK 4.1")).toEqual([flash, routed]);
        expect(filterModels(catalog, "openrouter FAST 4.1")).toEqual([routed]);
        expect(filterModels(catalog, "deepseek-v4.1")).toEqual([flash, routed]);
        expect(filterModels(catalog, "unknown")).toEqual([]);
    });

    it("uses the first prefix and only marks a free suffix", () => {
        expect(modelTags(flash.id)).toEqual({ provider: "opencode", free: true });
        expect(modelTags(routed.id)).toEqual({ provider: "openrouter", free: false });
        expect(modelTags("a-free-preview")).toEqual({ provider: null, free: false });
    });

    it("pins available recents once in order and leaves the rest stable", () => {
        const ids = recentModels(JSON.stringify(["gone", flash.id, routed.id]), routed.id);
        expect(ids).toEqual([routed.id, "gone", flash.id]);
        expect(pinRecent(catalog, ids)).toEqual([routed, flash, ...catalog.slice(0, -2)]);
    });

    it("bounds and validates local history", () => {
        expect(recentModels("broken")).toEqual([]);
        expect(recentModels('[1,null,"a","b","c","d","e"]', "f")).toEqual(["f", "a", "b", "c", "d"]);
    });
});
