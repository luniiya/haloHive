const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Case- and accent-insensitive: every word of the query appears somewhere in the texts. */
export function textMatches(query: string, texts: readonly (string | null | undefined)[]): boolean {
    const words = fold(query).split(/\s+/).filter(Boolean);
    if (!words.length) return true;
    const hay = fold(texts.filter(Boolean).join(" "));
    return words.every((w) => hay.includes(w));
}
