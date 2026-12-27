/**
 * Math in agent replies. remark-math reads `$…$` and `$$…$$`; agents also write LaTeX's own
 * `\(…\)` and `\[…\]`, so those are turned into dollars first. A plain amount of money (`$5`,
 * `$1,200.50`) is escaped so two prices on one line don't become a formula, unless a formula closes
 * after it on the same line (`$2 \times 18 = 36$`). Code is left alone.
 */

// fenced blocks and inline code spans, kept as they are
const CODE = /(```[\s\S]*?(?:```|$)|~~~[\s\S]*?(?:~~~|$)|`[^`\n]*`)/;

// `$` + a number that ends there (`$5`, `$1,200.50`, `$3k`), not `$5$` or `$2x$`
const MONEY = /(^|[^\\$\w])\$(?=\d[\d,]*(?:\.\d+)?(?:[kKmMbB]n?)?(?![\w$]|\.\d))/g;

function prose(text: string): string {
    return text
        .replace(/\\\[([\s\S]+?)\\\]/g, (_m, body: string) => `\n$$\n${body.trim()}\n$$\n`)
        .replace(/\\\(([\s\S]+?)\\\)/g, (_m, body: string) => `$${body.trim()}$`)
        .replace(MONEY, (m: string, before: string, at: number, all: string) => (closesFormula(all, at + m.length) ? m : `${before}\\$`));
}

// what only a formula has between its dollars: a command, an operator, a power or an index
const MATHY = /[\\=^_{}+*/<>]|\d\s*-\s*\d/;

/**
 * True when the `$` that ends at `from` opens inline math (`$2 \times 18 = 36$`): the line has a closing `$`
 * (not after a space, not before a digit, as in pandoc) and what sits between them reads as math.
 */
function closesFormula(text: string, from: number): boolean {
    const end = text.indexOf("\n", from);
    const line = text.slice(from, end < 0 ? undefined : end);
    for (let i = line.indexOf("$"); i >= 0; i = line.indexOf("$", i + 1)) {
        if (line[i - 1] === "\\") continue;
        if (line[i + 1] === "$") return false;
        if (/\s/.test(line[i - 1] ?? " ") || /\d/.test(line[i + 1] ?? "")) continue;
        return MATHY.test(line.slice(0, i));
    }
    return false;
}

export function prepareMath(text: string): string {
    if (!/[$\\]/.test(text)) return text;
    return text
        .split(CODE)
        .map((part, i) => (i % 2 ? part : prose(part)))
        .join("");
}
