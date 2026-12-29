export const chords = { s: "sessions", c: "chat", p: "projects", h: "hive", n: "inbox", ",": "settings", g: "top" } as const;
export const routes = { hive: "/hive", inbox: "/inbox", settings: "/settings", stats: "/stats", new: "/new", newchat: "/chat/new" };
const commands = ["sessions", "chat", "projects", "help", "q", ...Object.keys(routes)];

export function command(input: string) {
    const name = input.trim().replace(/^:+/, "").trim();
    return commands.includes(name) ? name : null;
}

// Equal widths keep every label unambiguous as the visible target count grows.
export function hintLabels(count: number) {
    const keys = "asdfghjklqwertyuiopzxcvbnm";
    let width = 1;
    while (keys.length ** width < count) width++;
    return Array.from({ length: count }, (_, i) => {
        let label = "";
        for (let n = 0; n < width; n++) {
            label = keys[i % keys.length] + label;
            i = Math.floor(i / keys.length);
        }
        return label;
    });
}

export type Draft = { text: string; at: number };
let segmenter: Intl.Segmenter;

// Textarea offsets are UTF-16. Keep motions and deletions on whole graphemes.
export function edit({ text, at }: Draft, key: string, goal?: number) {
    segmenter ??= new Intl.Segmenter(undefined, { granularity: "grapheme" });
    const segments = segmenter.segment(text);
    const prev = (i: number) => segments.containing(i - 1)?.index ?? 0;
    const next = (i: number) => {
        const part = segments.containing(i);
        return part ? part.index + part.segment.length : text.length;
    };
    const start = (i: number) => i ? text.lastIndexOf("\n", i - 1) + 1 : 0;
    const end = (i: number) => {
        const index = text.indexOf("\n", i);
        return index < 0 ? text.length : index;
    };
    const first = (i: number) => start(i) + text.slice(start(i), end(i)).match(/^\s*/)![0].length;
    // Normal mode rests on the last character, except on empty lines.
    const clamp = (i: number, value = text) => {
        if (!i || value[i - 1] === "\n" || (i < value.length && value[i] !== "\n")) return i;
        return value === text ? prev(i) : segmenter.segment(value).containing(i - 1)!.index;
    };
    const pos = clamp(segments.containing(at)?.index ?? text.length);
    const left = start(pos), right = end(pos);
    const move = (offset: number, insert = false, column?: number) => ({
        text, at: insert ? offset : clamp(offset), insert, column,
    });
    const replace = (from: number, to: number, value = "", offset = from, insert = false) => {
        const result = text.slice(0, from) + value + text.slice(to);
        const cursor = insert ? offset : clamp(offset, result);
        return { text: result, at: cursor, insert, column: undefined };
    };
    const kind = (i: number) => {
        const char = segments.containing(i)?.segment ?? "";
        return /\s/.test(char) ? 0 : /[\p{L}\p{N}_]/u.test(char) ? 1 : 2;
    };
    switch (key) {
        case "Escape": return move(at > start(at) ? prev(at) : at);
        case "h": return move(Math.max(left, prev(pos)));
        case "l": return move(Math.min(right, next(pos)));
        case "0": return move(left);
        case "^": return move(first(pos));
        case "$": return move(right);
        case "gg": return move(first(0));
        case "G": return move(first(text.length));
        case "j":
        case "k": {
            if (key === "j" ? right === text.length : !left) return move(pos, false, goal);
            const target = key === "j" ? right + 1 : start(left - 1);
            const column = goal ?? Array.from(segmenter.segment(text.slice(left, pos))).length;
            let i = target;
            for (let n = 0; n < column && i < text.length && text[i] !== "\n"; n++) i = next(i);
            return move(i, false, column);
        }
        case "w":
        case "dw": {
            let i = pos;
            while (i < text.length && kind(i) === kind(pos)) i = next(i);
            while (i < text.length && !kind(i)) i = next(i);
            if (key === "dw") return replace(pos, right > pos ? Math.min(right, i) : i);
            return move(i);
        }
        case "b": {
            let i = prev(pos);
            while (i && !kind(i)) i = prev(i);
            while (i && kind(prev(i)) === kind(i)) i = prev(i);
            return move(i);
        }
        case "e": {
            let i = next(pos);
            while (i < text.length && !kind(i)) i = next(i);
            while (next(i) < text.length && kind(next(i)) === kind(i)) i = next(i);
            return move(i);
        }
        case "i": return move(pos, true);
        case "a": return move(Math.min(next(pos), right), true);
        case "I": return move(first(pos), true);
        case "A": return move(right, true);
        case "o": return replace(right, right, "\n", right + 1, true);
        case "O": return replace(left, left, "\n", left, true);
        case "x": return replace(pos, Math.min(next(pos), right));
        case "dd": return right < text.length
            ? replace(left, right + 1, "", left + first(right + 1) - right - 1)
            : replace(Math.max(0, left - 1), right, "", left ? first(left - 1) : 0);
        case "D":
        case "C": return replace(pos, right, "", pos, key === "C");
        default: return move(pos);
    }
}
