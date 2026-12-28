import { expect, it } from "vitest";
import { CHAT_MS, conversation, lineAt, topicFor, type Speaker } from "./chatterModel";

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
    expect(lineAt(talk, 0)).toEqual({ speaker: a, text: "coffee?" });
    expect(lineAt(talk, 1499)).toBeNull();
    expect(lineAt(talk, 1500)).toEqual({ speaker: b, text: "☕" });
    expect(lineAt(talk, 3000)).toBeNull();
    expect(conversation([a, { ...b, x: 6 }], 0)?.second).toBeUndefined();
    expect(conversation([a, { ...b, topic: "work" }], 0)?.second).toBeUndefined();
    expect(conversation([{ ...a, topic: "tv" }, { ...b, topic: "fish" }], 0)?.reply).toBe("game on!");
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
