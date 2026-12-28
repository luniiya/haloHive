type Rec = Record<string, unknown>;

const KEYS = ["command", "file_path", "notebook_path", "pattern", "path", "url", "query", "description", "prompt"] as const;

/** One line describing what a tool call does, from its most telling input field. */
export function toolSummary(input: unknown, home?: string): string {
    if (typeof input === "string") return oneLine(input);
    if (!input || typeof input !== "object" || Array.isArray(input)) return "";
    const rec = input as Rec;
    for (const key of KEYS) {
        const v = rec[key];
        if (typeof v === "string" && v.trim()) return oneLine(home ? shortenHome(v, home) : v);
    }
    return "";
}

const oneLine = (s: string) => {
    const line = s.trim().split("\n")[0] ?? "";
    return line.length > 160 ? line.slice(0, 159) + "…" : line;
};

const shortenHome = (s: string, home: string) => (s.startsWith(home + "/") ? "~" + s.slice(home.length) : s);

/** Pretty JSON for a tool input, or the string itself. */
export function formatToolInput(input: unknown): string {
    if (typeof input === "string") return input;
    try {
        return JSON.stringify(input, null, 2) ?? "";
    } catch {
        return String(input);
    }
}

/** Tool input without internal bookkeeping keys (`_halohive`, ...). */
export function visibleToolInput(input: unknown): unknown {
    if (!input || typeof input !== "object" || Array.isArray(input)) return input;
    return Object.fromEntries(Object.entries(input).filter(([k]) => !k.startsWith("_")));
}

/** Only replace the raw tool body when every file has a renderable patch. */
export function turnPatches(input: unknown) {
    const files = (input as Rec | null)?.files;
    if (!Array.isArray(files) || !files.length) return null;
    const patches: { path: string; text: string }[] = [];
    for (const file of files) {
        if (typeof file?.file_path !== "string" || typeof file.unified_diff !== "string" || !/^@@ -\d+(?:,\d+)? \+\d+(?:,\d+)? @@/m.test(file.unified_diff)) return null;
        patches.push({ path: file.file_path, text: file.unified_diff });
    }
    return patches;
}
