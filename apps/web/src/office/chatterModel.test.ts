import { expect, it } from "vitest";
import { CHAT_MS, fuelLines, lines, skits, conversation, lineAt, topicFor, type Speaker } from "./chatterModel";

const a: Speaker = { id: "a", topic: "coffee", x: 1, y: 1 };
const b: Speaker = { id: "b", topic: "boba", x: 2, y: 1 };

it("leaves a quiet gap after a single line and rotates the speaker", () => {
    const talk = conversation([b, a], 2);
    expect(lineAt(talk, 0)?.speaker).toBe(a);
    expect(lineAt(talk, 2400)).toBeNull();
    expect(lineAt(talk, CHAT_MS - 1)).toBeNull();
    expect(conversation([a, b], 5)?.first).toBe(b);
    expect(conversation([], 0)).toBeNull();
});

it("gives a nearby agent the floor after 1.5 seconds", () => {
    const talk = conversation([a, b], 0);
    expect(talk).toEqual(conversation([b, a], 0));
    expect(lineAt(talk, 0)).toEqual({ speaker: a, text: "more coffee?" });
    expect(lineAt(talk, 1499)).toBeNull();
    expect(lineAt(talk, 1500)).toEqual({ speaker: b, text: "already on #4" });
    expect(lineAt(talk, 3000)).toBeNull();
    expect(conversation([a, { ...b, x: 6 }], 0)?.second).toBeUndefined();
    expect(conversation([a, { ...b, topic: "work" }], 0)?.second).toBeUndefined();
    expect(conversation([{ ...a, topic: "tv" }, { ...b, topic: "fish" }], 0)?.reply).toBe("prepare to lose");
});

it("matches refreshments and leaves existing conversations alone", () => {
    expect(topicFor("break", "espresso")).toBe("coffee");
    expect(topicFor("drink", "boba")).toBe("boba");
    expect(topicFor("break", "vending")).toBe("eat");
    expect(topicFor("toaster")).toBeNull();
    expect(topicFor("chat")).toBeNull();
});

it("occasionally compacts a wakeful agent", () => {
    expect(conversation([a], 1)?.compact).toBe(true);
    expect(conversation([{ ...a, topic: "nap" }], 1)?.compact).toBe(false);
});

it("keeps every solo and exchange short enough for a pixel bubble", () => {
    const solos = new Set([...Object.values(lines).flat(), ...fuelLines]);
    expect(solos.size).toBeGreaterThanOrEqual(80);
    expect(new Set(skits.map(([q]) => q)).size).toBeGreaterThanOrEqual(30);
    for (const text of [...solos, ...skits.flat()]) {
        expect(text.split(" ").length, text).toBeGreaterThanOrEqual(2);
        expect(text.split(" ").length, text).toBeLessThanOrEqual(5);
    }
});

it("rotates the entire script between two different desk agents without overlap", () => {
    const desk = { ...a, topic: "desk" } as const;
    const worker = { ...b, topic: "work" } as const;
    skits.forEach(([text, reply], i) => {
        const talk = conversation([worker, desk], 3 * i);
        const [first, second] = i % 2 ? [worker, desk] : [desk, worker];
        expect(lineAt(talk, -1)).toBeNull();
        expect(lineAt(talk, 1399)).toEqual({ speaker: first, text });
        expect(lineAt(talk, 1400)).toBeNull();
        expect(lineAt(talk, 1500)).toEqual({ speaker: second, text: reply });
        expect(lineAt(talk, 3000)).toBeNull();
    });
    expect(conversation([desk, desk], 0)?.second).toBeUndefined();
});

it("mentions spare fuel only while there is some, and lets sleepers sleep", () => {
    const said = (fuel: boolean, topic: Speaker["topic"] = "desk") => Array.from({ length: 60 }, (_, slot) => conversation([{ ...a, topic }], slot, fuel)!.text).filter((text) => fuelLines.includes(text));
    expect(new Set(said(true)).size).toBe(fuelLines.length);
    expect(said(true)).toHaveLength(10);
    expect(said(false)).toEqual([]);
    expect(said(true, "nap")).toEqual([]);
});
