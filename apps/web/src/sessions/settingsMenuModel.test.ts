import { describe, expect, it } from "vitest";

import { menuGroups } from "./settingsMenuModel";

const texts = (id: string) => (id === "composer" ? ["Composer", "Enter sends"] : [id]);

describe("menuGroups", () => {
    it("lists every group in order, admin row only for admins", () => {
        const all = menuGroups("", { isAdmin: false, texts });
        expect(all.map((g) => g.group)).toEqual(["account", "general", "agents", "sessions", "system"]);
        expect(all[0]?.items.map((c) => c.id)).toEqual(["account", "machines", "stats"]);
        expect(menuGroups("", { isAdmin: true, texts })[0]?.items.map((c) => c.id)).toEqual(["account", "admin", "machines", "stats"]);
    });

    it("filters rows by the texts of their page and drops empty groups", () => {
        expect(menuGroups("enter", { isAdmin: false, texts })).toEqual([{ group: "sessions", items: [{ id: "composer", group: "sessions", to: "/settings/composer" }] }]);
        expect(menuGroups("nothing here", { isAdmin: false, texts })).toEqual([]);
    });

    it("hides categories that aren't available", () => {
        const g = menuGroups("", { isAdmin: false, texts, available: (id) => id !== "memory" });
        expect(g.find((x) => x.group === "agents")?.items.map((c) => c.id)).toEqual(["agents", "profiles", "subagents", "mcp", "actions"]);
    });
});
