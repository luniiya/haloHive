/** Slash-command suggestions for the composer: the agent's command list from session metadata. */

export type SlashCommand = { command: string; description?: string };

/** Always offered, even before the agent has published its own list. */
const DEFAULTS: SlashCommand[] = [
    { command: "compact", description: "Compact the conversation history" },
    { command: "clear", description: "Clear the conversation" },
];

const clean = (name: unknown) => (typeof name === "string" ? name.trim().replace(/^\/+/, "") : "");

/** Commands from `metadata.slashCommandDetails` (with descriptions) and `metadata.slashCommands`, deduped. */
export function slashCommands(meta: Record<string, unknown>): SlashCommand[] {
    const out = new Map<string, SlashCommand>();
    const add = (command: string, description?: string) => {
        if (!command || /\s/.test(command)) return;
        const prev = out.get(command);
        if (!prev) out.set(command, description ? { command, description } : { command });
        else if (!prev.description && description) prev.description = description;
    };
    const details = Array.isArray(meta.slashCommandDetails) ? meta.slashCommandDetails : [];
    for (const d of details) {
        if (!d || typeof d !== "object") continue;
        const r = d as Record<string, unknown>;
        add(clean(r.command), typeof r.description === "string" && r.description.trim() ? r.description.trim() : undefined);
    }
    for (const name of Array.isArray(meta.slashCommands) ? meta.slashCommands : []) add(clean(name));
    for (const d of DEFAULTS) add(d.command, d.description);
    return [...out.values()];
}

/** The partial command being typed: text starts with `/` and the caret is still inside the first word. */
export function slashQuery(text: string, caret: number): string | null {
    if (!text.startsWith("/")) return null;
    const word = text.slice(1, caret);
    if (caret < 1 || /\s/.test(word)) return null;
    const rest = text.slice(caret);
    if (rest && !/^\s/.test(rest)) return null;
    return word.toLowerCase();
}

/** Prefix matches first, then substring matches; an exact full match alone hides the list. */
export function matchCommands(all: readonly SlashCommand[], query: string, limit = 50): SlashCommand[] {
    const q = query.toLowerCase();
    const prefix: SlashCommand[] = [];
    const inside: SlashCommand[] = [];
    for (const c of all) {
        const name = c.command.toLowerCase();
        if (name.startsWith(q)) prefix.push(c);
        else if (q && name.includes(q)) inside.push(c);
    }
    prefix.sort((a, b) => a.command.localeCompare(b.command));
    const hits = [...prefix, ...inside];
    if (hits.length === 1 && hits[0]?.command.toLowerCase() === q) return [];
    return hits.slice(0, limit);
}

/** Text after picking a command: `/name ` plus whatever followed the typed word. */
export function applyCommand(text: string, caret: number, command: string): { text: string; caret: number } {
    const rest = text.slice(caret).replace(/^\s+/, "");
    const head = `/${command} `;
    return { text: head + rest, caret: head.length };
}
