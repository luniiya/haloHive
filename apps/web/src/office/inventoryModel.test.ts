import { describe, expect, it } from "vitest";

import type { OfficeSession } from "./agentsModel";
import { COLLECTIBLE_ART, COLLECTIBLE_INK, pixelRuns } from "./inventoryArt";
import { bagKey, COLLECTIBLES, ensureBags, finishedTurns, MAX_BAGS, MAX_COUNT, parseBags, pickUp, servedItem, starterBag, toggleHeld, TURN_COOLDOWN_MS, turnItem, visitItem, VISIT_COOLDOWN_MS, type Bags } from "./inventoryModel";

const NOW = 1_800_000_000_000;
const claude = { id: "s1", harness: "claude" };
const start = (): Bags => ensureBags({}, [claude], NOW);
const session = (id: string, over: Partial<OfficeSession> = {}): OfficeSession => ({ id, harness: "claude", project: null, busy: true, working: false, needsYou: false, title: "", ...over });

describe("starter items", () => {
    it("match the harness, with a duck for the ones it doesn't know", () => {
        expect(starterBag(claude, NOW).counts).toEqual({ espresso: 1, duck: 1 });
        expect(starterBag({ id: "x", harness: "other" }, NOW).counts).toEqual({ duck: 1 });
        for (const harness of ["claude", "codex", "agy", "grok", "copilot", "qwen", "opencode", "deepseek", "other"]) {
            const n = Object.keys(starterBag({ id: "x", harness }, NOW).counts).length;
            expect(n).toBeGreaterThanOrEqual(1);
            expect(n).toBeLessThanOrEqual(2);
        }
    });

    it("go by the mascot of its model", () => {
        const plain = { id: "x", harness: "opencode" };
        expect(starterBag({ ...plain, look: "deepseek" }, NOW)).toEqual(starterBag({ id: "x", harness: "deepseek" }, NOW));
        expect(starterBag({ ...plain, look: "deepseek" }, NOW)).not.toEqual(starterBag(plain, NOW));
    });

    it("are a crown and a star for a pinned session", () => {
        expect(starterBag({ ...claude, pinned: true }, NOW).counts).toEqual({ crown: 1, star: 1 });
    });

    it("are given once, and nothing starts equipped", () => {
        const bags = start();
        expect(bags.s1!.held).toBeNull();
        expect(ensureBags(bags, [claude], NOW + 1)).toBe(bags);
    });

    it("add the crown when a session is pinned later, only once, and keep it after", () => {
        const pinned = ensureBags(start(), [{ ...claude, pinned: true }], NOW);
        expect(pinned.s1!.counts).toEqual({ espresso: 1, duck: 1, crown: 1, star: 1 });
        expect(ensureBags(pinned, [{ ...claude, pinned: true }], NOW)).toBe(pinned);
        expect(ensureBags(pinned, [claude], NOW)).toBe(pinned);
    });
});

describe("bagKey", () => {
    it("follows the session, also while the agent rests after it", () => {
        expect(bagKey({ id: "claude-1", sessionId: "s1", lastSessionId: "s0" })).toBe("s1");
        expect(bagKey({ id: "claude-1", sessionId: null, lastSessionId: "s1" })).toBe("s1");
        expect(bagKey({ id: "claude-1", sessionId: null, lastSessionId: null })).toBe("claude-1");
    });
});

describe("pickup triggers", () => {
    it("give what the place has", () => {
        expect(visitItem("break", "espresso")).toBe("espresso");
        expect(visitItem("drink", "boba")).toBe("boba");
        expect(visitItem("eat", "fridge")).toBe("snack");
        expect(visitItem("break", "vending")).toBe("energy");
        expect(visitItem("tv", "tv")).toBe("headphones");
        expect(visitItem("sketch", "board")).toBe("floppy");
        expect(visitItem("water", "plant")).toBe("succulent");
    });

    it("give nothing on the bare floor, at a table or on an errand for a colleague", () => {
        expect(visitItem("dance", undefined)).toBeNull();
        expect(visitItem("drink", "snackTable")).toBeNull();
        expect(visitItem("deliver", "coffee")).toBeNull();
    });

    it("keep the treat brought to a desk", () => {
        expect([servedItem("coffee"), servedItem("boba"), servedItem("food"), servedItem(null)]).toEqual(["espresso", "boba", "snack", null]);
    });

    it("count a turn as finished only when it ran to its end", () => {
        const was = new Set(["done", "asks", "ended", "busy"]);
        const now = [session("done"), session("asks", { needsYou: true }), session("ended", { busy: false }), session("busy", { working: true }), session("new")];
        expect(finishedTurns(was, now)).toEqual(["done"]);
    });

    it("spread finished turns over the work items", () => {
        let bags = ensureBags({}, [{ id: "s1", harness: "qwen" }], NOW);
        const got = [];
        for (let i = 0; i < 4; i++) {
            const item = turnItem(bags.s1!);
            got.push(item);
            bags = pickUp(bags, "s1", item, "turn", NOW + i * TURN_COOLDOWN_MS);
        }
        expect(got).toEqual(["floppy", "star", "floppy", "duck"]);
    });
});

describe("pickUp", () => {
    it("adds one and leaves other agents alone", () => {
        const bags = ensureBags({}, [claude, { id: "s2", harness: "codex" }], NOW);
        const next = pickUp(bags, "s1", "boba", "boba", NOW);
        expect(next.s1!.counts).toEqual({ espresso: 1, duck: 1, boba: 1 });
        expect(next.s2).toBe(bags.s2);
        expect(bags.s1!.counts.boba).toBeUndefined();
    });

    it("counts one visit once, however often it is seen", () => {
        const once = pickUp(start(), "s1", "espresso", "espresso", NOW);
        expect(pickUp(once, "s1", "espresso", "espresso", NOW + VISIT_COOLDOWN_MS - 1)).toBe(once);
        expect(pickUp(once, "s1", "espresso", "espresso", NOW + VISIT_COOLDOWN_MS).s1!.counts.espresso).toBe(3);
        // another place is another visit
        expect(pickUp(once, "s1", "boba", "boba", NOW + 1).s1!.counts.boba).toBe(1);
    });

    it("is not locked by a clock that was set back", () => {
        const once = pickUp(start(), "s1", "boba", "boba", NOW);
        expect(pickUp(once, "s1", "boba", "boba", NOW - 60_000).s1!.counts.boba).toBe(2);
    });

    it("stops at a full slot and ignores agents without a bag", () => {
        const full = parseBags(JSON.stringify({ s1: { counts: { boba: MAX_COUNT }, held: null, got: {}, at: NOW } }));
        expect(pickUp(full, "s1", "boba", "boba", NOW)).toBe(full);
        expect(pickUp(full, "nobody", "boba", "boba", NOW)).toBe(full);
    });
});

describe("equipping", () => {
    it("holds one item at a time and puts it away on the second click", () => {
        const duck = toggleHeld(start(), "s1", "duck", NOW);
        expect(duck.s1!.held).toBe("duck");
        const cup = toggleHeld(duck, "s1", "espresso", NOW);
        expect(cup.s1!.held).toBe("espresso");
        expect(toggleHeld(cup, "s1", "espresso", NOW).s1!.held).toBeNull();
        expect(cup.s1!.counts).toEqual({ espresso: 1, duck: 1 });
    });

    it("needs the item", () => {
        const bags = start();
        expect(toggleHeld(bags, "s1", "crown", NOW)).toBe(bags);
        expect(toggleHeld(bags, "nobody", "duck", NOW)).toBe(bags);
    });
});

describe("persistence", () => {
    it("survives a round trip", () => {
        const bags = toggleHeld(pickUp(start(), "s1", "floppy", "turn", NOW), "s1", "floppy", NOW);
        expect(parseBags(JSON.stringify(bags))).toEqual(bags);
    });

    it("drops junk", () => {
        for (const raw of [null, "", "nope", "[]", "3", "null", '{"a":1}', '{"a":{"counts":{"gold":4}}}']) expect(parseBags(raw)).toEqual({});
        const odd = { s1: { counts: { duck: 2.7, boba: -1, star: "9", crown: 5000 }, held: "boba", got: { turn: "x", duck: 5 }, at: "y" } };
        expect(parseBags(JSON.stringify(odd))).toEqual({ s1: { counts: { duck: 2, crown: MAX_COUNT }, held: null, got: { duck: 5 }, at: 0 } });
    });

    it("forgets the bags untouched for longest, never one in the office", () => {
        const old = Object.fromEntries(Array.from({ length: MAX_BAGS }, (_, i) => [`old${i}`, starterBag(claude, NOW + i)]));
        const next = ensureBags(old, [{ id: "old0", harness: "claude" }, { id: "new", harness: "claude" }], NOW + 9999);
        expect(Object.keys(next)).toHaveLength(MAX_BAGS);
        expect(next.old0).toBeDefined();
        expect(next.new).toBeDefined();
        expect(next.old1).toBeUndefined();
    });
});

describe("art", () => {
    it("draws all ten as clean maps small enough to carry", () => {
        expect(COLLECTIBLES).toHaveLength(10);
        for (const item of COLLECTIBLES) {
            const map = COLLECTIBLE_ART[item];
            expect(new Set(map.map((r) => r.length)).size, item).toBe(1);
            expect(map[0]!.length, item).toBeLessThanOrEqual(12);
            expect(map.length, item).toBeLessThanOrEqual(12);
            for (const ch of map.join("").replaceAll(".", "")) expect(COLLECTIBLE_INK[ch], `${item} ${ch}`).toBeDefined();
            const area = pixelRuns(map).reduce((n, r) => n + r.w, 0);
            expect(area, item).toBe(map.join("").replaceAll(".", "").length);
        }
    });
});
