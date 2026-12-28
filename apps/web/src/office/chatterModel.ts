import type { Act } from "./activityModel";

const lines = {
    work: ["shipping...", "one more test", "who broke main?", "compiling...", "💡", "found the bug!", "works locally", "green at last!", "off by one...", "🔥", "just one tab", "git happens"],
    coffee: ["☕", "coffee first", "bean there", "double shot!", "brew pending"],
    boba: ["extra pearls!", "boba break", "slurp!", "bubble sort"],
    eat: ["snack overflow", "cron munch", "last cookie?", "byte sized", "nom nom"],
    tv: ["plot twist!", "one episode", "no spoilers!", "popcorn?"],
    ping: ["nice spin!", "your serve", "match point!", "pong!"],
    arcade: ["new high score!", "one more life", "combo!", "button mash!"],
    run: ["running tests", "leg day!", "sprint review"],
    lift: ["heavy build", "one more rep", "🔥"],
    fish: ["ooh shiny", "hi little fin!", "fish debugger", "blub blub", "✨"],
    sketch: ["hear me out", "tiny diagram", "💡", "needs arrows"],
    read: ["ah, the docs", "page 404", "plot thickens"],
    nap: ["power nap", "zzz...", "sleep(5)", "saving RAM"],
    water: ["grow little git", "root access"],
    window: ["cloud storage", "nice pixels"],
    dance: ["🎵", "merge party!"],
    hop: ["boing!", "✨"],
    wander: ["thinking...", "ping pong?", "💡"],
    deliver: ["special delivery!", "on my way"],
};
type Topic = keyof typeof lines;
export type Speaker = { id: string; topic: Topic; x: number; y: number };
export function topicFor(act: Act, source?: string): Topic | null {
    if (act === "chat" || act === "toaster") return null; // already have their own dialogue
    if (act === "drink" || act === "break") {
        if (source === "boba") return "boba";
        return source === "espresso" || source === "coffee" ? "coffee" : "eat";
    }
    return act;
}

const kitchen = ["eat", "coffee", "boba"];
const lounge = ["tv", "arcade", "ping", "fish", "run", "lift"];
const kitchenTalk = [["coffee?", "☕"], ["snack run?", "yes please!"], ["last cookie?", "split it!"]];
const loungeTalk = [["ping pong?", "game on!"], ["rematch?", "🔥"], ["break time?", "finally!"]];

export const CHAT_MS = 5000;
export function conversation(people: Speaker[], slot: number) {
    if (!people.length) return null;
    const sorted = [...people].sort((a, b) => a.id.localeCompare(b.id));
    const first = sorted[slot % sorted.length]!;
    if (slot % 3 === 0) {
        for (let i = 0; i < sorted.length; i++) {
            const a = sorted[(slot / 3 + i) % sorted.length]!;
            const room = kitchen.includes(a.topic) ? kitchen : lounge.includes(a.topic) ? lounge : null;
            if (!room) continue;
            const b = sorted.find((p) => p !== a && room.includes(p.topic) && Math.hypot(a.x - p.x, a.y - p.y) <= 3);
            if (!b) continue;
            const pair = (room === kitchen ? kitchenTalk : loungeTalk)[(slot / 3) % 3]!;
            return { first: a, text: pair[0]!, second: b, reply: pair[1]!, compact: false };
        }
    }
    const pool = lines[first.topic];
    const compact = slot % 17 === 1 && first.topic !== "nap";
    return { first, text: compact ? "/compact" : pool[(Math.floor(slot / sorted.length) + slot % sorted.length) % pool.length]!, compact };
}

export function lineAt(talk: ReturnType<typeof conversation>, age: number) {
    if (!talk || age < 0) return null;
    if (talk.second && age >= 1500 && age < 3000) return { speaker: talk.second, text: talk.reply };
    if (age >= (talk.second ? 1400 : talk.compact ? 1000 : 2400)) return null;
    return { speaker: talk.first, text: talk.text };
}
