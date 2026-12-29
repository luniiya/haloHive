import { describe, expect, it } from "vitest";

import { backTarget, hasPageNav, isRootPage } from "./phoneNavModel";

describe("backTarget", () => {
    it("top pages go home", () => {
        for (const p of ["/settings", "/inbox", "/automations", "/new", "/archived"]) expect(backTarget(p)).toBe("/");
    });
    it("sub pages go to their parent", () => {
        expect(backTarget("/settings/appearance")).toBe("/settings");
        expect(backTarget("/settings/agent/claude")).toBe("/settings/agents");
        expect(backTarget("/machines")).toBe("/settings");
        expect(backTarget("/machines/m1")).toBe("/machines");
        expect(backTarget("/automations/new")).toBe("/automations");
        expect(backTarget("/automations/a1")).toBe("/automations");
        expect(backTarget("/automations/a1/edit")).toBe("/automations/a1");
        expect(backTarget("/direct")).toBe("/new");
        expect(backTarget("/stats")).toBe("/settings");
    });
});

describe("hasPageNav", () => {
    it("skips home and sessions", () => {
        expect(hasPageNav("/")).toBe(false);
        expect(hasPageNav("/s/abc")).toBe(false);
        expect(hasPageNav("/settings")).toBe(true);
    });
});

describe("isRootPage", () => {
    it("nav places are roots", () => {
        for (const p of ["/", "/inbox", "/hive", "/settings", "/automations", "/settings/"]) expect(isRootPage(p)).toBe(true);
    });
    it("pages under them are not", () => {
        for (const p of ["/settings/appearance", "/machines", "/machines/m1", "/automations/a1", "/new", "/archived"]) expect(isRootPage(p)).toBe(false);
    });
});
