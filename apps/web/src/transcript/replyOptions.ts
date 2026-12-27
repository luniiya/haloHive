/**
 * Agents with "suggested replies" on end a message with
 * `<options><option>A</option><option>B</option></options>`. Split that off the text so it can be
 * shown as buttons. Text without a well-formed block comes back unchanged.
 */
export function splitReplyOptions(text: string): { text: string; options: string[] } {
    const match = /<options>([\s\S]*?)<\/options>\s*$/.exec(text);
    if (!match) return { text, options: [] };
    const options = [...(match[1] ?? "").matchAll(/<option>([\s\S]*?)<\/option>/g)]
        .map((m) => (m[1] ?? "").trim())
        .filter(Boolean);
    return { text: text.slice(0, match.index).trimEnd(), options };
}
