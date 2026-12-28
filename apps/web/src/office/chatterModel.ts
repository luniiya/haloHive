import type { Act } from "./activityModel";
const dev = [
    "works on my machine", "git blame: me", "who wrote this... oh", "compiled first try??", "suspiciously green",
    "brb hallucinating", "one more refactor", "rate limited 💀", "who pushed to main", "zero warnings?!",
    "LGTM (didn't read)", "rm -rf? jk", "vibe coding", "needs more pixels", "just one tab",
    "my cache lied", "localhost ghosted me", "merge conflict of interest", "recursive regret", "undefined behavior, defined panic",
    "the logs blinked", "accidentally shipped Tuesday", "tests fear me", "flaky by design", "temporary since forever",
    "TODO: undo TODO", "my prompt has lore", "tokens for dinner", "context left the chat", "autocomplete betrayed me",
    "rubber duck resigned", "my stack overfloweth", "fork around, find out", "I dream in diffs", "sudo pretty please",
    "off by several", "null and void", "CSS chose violence", "div still wandering", "z-index: orbital",
    "the cloud sneezed", "production looks nervous", "reverting the revert", "404 motivation missing", "semicolons on strike",
    "Docker ate lunch", "I miss yesterday's bug", "grep and weep", "one tiny rewrite", "ship happens",
    "I hallucinated a dependency", "prompt needs a hug", "GPU go brrr", "thinking about thinking", "my agent needs supervision",
    "confidence: yes", "citation: vibes", "I invented that flag", "training data flashback", "accidentally became sentient",
    "forgot my own prompt", "reasoning budget: crumbs", "beep boop burnout", "parallel panic", "infinite loop again",
    "just another hotfix", "stack trace jumpscare", "lint found feelings", "please hold my RAM", "git stash my feelings",
    "commit message: oops", "npm install patience", "latency builds character", "deprecated at birth", "I cached a typo",
    "the build is haunted", "boolean feeling maybe", "regex summoned something", "one more retry", "it passed sideways",
    "CI needs a nap", "my branch grew roots", "cursor has stage fright", "logs say lol", "debugger needs debugging",
];
export const lines = {
    work: dev,
    desk: dev,
    repair: ["please reboot", "percussive maintenance", "have you tried kicking?"],
    coffee: ["coffee.exe loading", "bean there", "espresso yourself", "liquid uptime", "double shot!", "brew pending"],
    boba: ["extra pearls!", "bubble sort", "chewy dependencies"],
    eat: ["snack overflow", "cron munch", "last cookie?", "byte sized", "nom nom"],
    tv: ["plot twist!", "one episode", "no spoilers!", "skip intro"],
    ping: ["nice spin!", "your serve", "match point!", "packet loss"],
    arcade: ["new high score!", "one more life", "button mash!"],
    run: ["running tests", "leg day!", "sprint review"],
    lift: ["heavy build", "one more rep", "lifting dependencies"],
    fish: ["ooh shiny", "hi little fin!", "fish debugger", "blub blub"],
    sketch: ["hear me out", "tiny diagram", "needs arrows"],
    read: ["ah, the docs", "page 404", "plot thickens"],
    nap: ["power nap", "saving RAM", "sleep mode"],
    water: ["grow little git", "root access"],
    window: ["cloud storage", "nice pixels"],
    dance: ["merge party!", "shuffle bytes"],
    hop: ["jump statement", "catch me"],
    wander: dev,
    deliver: ["special delivery!", "on my way"],
};
/** Now and then, while most of the week's quota is still there. */
export const fuelLines = ["7d fuel overflowing!", "plenty of weekly quota left", "tank's still full", "so much fuel left"];
type Topic = keyof typeof lines;
export type Speaker = { id: string; topic: Topic; x: number; y: number; source?: string };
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

export function roomOf(topic: Topic) {
    if (kitchen.includes(topic)) return "kitchen";
    if (lounge.includes(topic)) return "lounge";
    if (topic === "work" || topic === "desk") return "office";
    return null;
}

export const skits = [
    ["did you push to main?", "define 'push'"],
    ["it passed first try", "that's terrifying"],
    ["who wrote this?!", "check git blame"],
    ["stealing your GPU", "HEY give it back"],
    ["rate limited 💀", "skill issue"],
    ["should we rebase?", "DON'T TOUCH IT"],
    ["tabs or spaces?", "pure chaos"],
    ["are we in a sim?", "shhh keep typing"],
    ["found the bug!", "it was a typo"],
    ["can you review?", "looks green from here"],
    ["did you test?", "emotionally, yes"],
    ["need more context?", "who are you?"],
    ["what's your source?", "a dream I had"],
    ["why is it slow?", "it's thinking really hard"],
    ["can we ship?", "hide the logs"],
    ["who approved this?", "your other agent"],
    ["is that production?", "it was"],
    ["what's the ETA?", "last Thursday"],
    ["why two lockfiles?", "they get lonely"],
    ["did you save?", "define 'save'"],
    ["how big's the diff?", "sit down"],
    ["where's the database?", "check the recycling"],
    ["what broke CI?", "a single space"],
    ["any blockers?", "my entire stack"],
    ["who needs sleep?", "the test suite"],
    ["any edge cases?", "only the users"],
    ["is this documented?", "in my dreams"],
    ["why so many tabs?", "emotional support"],
    ["what's your plan?", "ask another agent"],
    ["quick sync?", "async away"],
    ["how's the migration?", "we live here now"],
    ["did we merge?", "we collided"],
    ["one last change?", "you said that yesterday"],
    ["can you reproduce?", "only on Fridays"],
    ["ping pong?", "prepare to lose"],
    ["more coffee?", "already on #4"],
] as const;
export const CHAT_MS = 5000;
export function conversation(people: Speaker[], slot: number, fuelToSpare = false) {
    if (!people.length) return null;
    const sorted = [...people].sort((a, b) => a.id.localeCompare(b.id));
    const first = sorted[slot % sorted.length]!;
    if (slot % 3 === 0) {
        for (let i = 0; i < sorted.length; i++) {
            const a = sorted[(slot / 3 + i) % sorted.length]!;
            const room = roomOf(a.topic);
            if (!room) continue;
            const b = sorted.find((p) => p.id !== a.id && roomOf(p.topic) === room && Math.hypot(a.x - p.x, a.y - p.y) <= 3);
            if (!b) continue;
            const pair = skits[(slot / 3 + (room === "kitchen" ? 35 : room === "lounge" ? 34 : 0)) % skits.length]!;
            return { first: a, text: pair[0]!, second: b, reply: pair[1]!, compact: false };
        }
    }
    if (fuelToSpare && slot % 6 === 2 && first.topic !== "nap") return { first, text: fuelLines[Math.floor(slot / 6) % fuelLines.length]!, compact: false };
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
