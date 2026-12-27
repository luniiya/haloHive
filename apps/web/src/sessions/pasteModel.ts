/**
 * Numbered paste markers in the composer, like Claude Code: a pasted image puts `[Image #1]` at the
 * caret (and is uploaded as `image-1.png`, so the agent can tell which file each marker means); a long
 * pasted text becomes `[Pasted text #2 +26 lines]` and is sent as the attached file `pasted-text-2.txt`,
 * so it never lands in the prompt itself.
 */

/** Pasted text longer than this goes into a file. */
const COLLAPSE_LINES = 8;
const COLLAPSE_CHARS = 800;

export const imageToken = (n: number) => `[Image #${n}]`;

const lineCount = (text: string) => text.split(/\r\n|\r|\n/).length;

export function textToken(n: number, text: string): string {
    const extra = lineCount(text) - 1;
    return extra > 0 ? `[Pasted text #${n} +${extra} lines]` : `[Pasted text #${n}]`;
}

export const shouldCollapse = (text: string) => lineCount(text) > COLLAPSE_LINES || text.length > COLLAPSE_CHARS;

/** Upload name for pasted image number `n`: clipboard images are all called "image.png". */
export function pastedImageName(name: string, mimeType: string, n: number): string {
    const fromName = /\.([a-z0-9]{1,5})$/i.exec(name)?.[1];
    const fromType = /^image\/([a-z0-9]+)/i.exec(mimeType)?.[1]?.replace("jpeg", "jpg");
    return `image-${n}.${(fromName ?? fromType ?? "png").toLowerCase()}`;
}

/** Upload name for pasted text number `n`. */
export const pastedTextName = (n: number) => `pasted-text-${n}.txt`;

/** Inserts `token` over the selection [start, end), padding it with spaces so it never glues onto a word. */
export function insertToken(text: string, start: number, end: number, token: string): { text: string; caret: number } {
    const before = text.slice(0, start);
    const after = text.slice(end);
    const lead = before && !/\s$/.test(before) ? " " : "";
    const trail = after && !/^\s/.test(after) ? " " : "";
    const head = `${before}${lead}${token}${trail}`;
    return { text: head + after, caret: head.length };
}

/** Drops a marker (and one space next to it) from the text. */
export function removeToken(text: string, token: string): string {
    const at = text.indexOf(token);
    if (at < 0) return text;
    let start = at;
    let end = at + token.length;
    if (text[end] === " ") end++;
    else if (start > 0 && text[start - 1] === " ") start--;
    return text.slice(0, start) + text.slice(end);
}

/** Next free marker number: one past the highest used in the draft or by an attached file's marker. */
export function nextPasteNumber(text: string, tokens: readonly (string | undefined)[] = []): number {
    let max = 0;
    for (const m of [text, ...tokens].join(" ").matchAll(/\[(?:Image|Pasted text) #(\d+)/g)) max = Math.max(max, Number(m[1]));
    return max + 1;
}
