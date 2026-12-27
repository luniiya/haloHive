import { describe, expect, it } from "vitest";

import { prepareMath } from "./mathModel";

describe("prepareMath", () => {
    it("turns LaTeX delimiters into dollars", () => {
        expect(prepareMath("so \\(x^2\\) holds")).toBe("so $x^2$ holds");
        expect(prepareMath("\\[ a+b \\]")).toBe("\n$$\na+b\n$$\n");
    });

    it("keeps dollar math as it is", () => {
        expect(prepareMath("area $\\pi r^2$ and $2x$, $5$")).toBe("area $\\pi r^2$ and $2x$, $5$");
        expect(prepareMath("$$\nE=mc^2\n$$")).toBe("$$\nE=mc^2\n$$");
    });

    it("escapes amounts of money", () => {
        expect(prepareMath("costs $5 or $1,200.50, maybe $3k.")).toBe("costs \\$5 or \\$1,200.50, maybe \\$3k.");
    });

    it("keeps a formula that starts with a number as math", () => {
        const line = "$2 \\times 18 = 36$, and $48 - 36 = 12$. The remainder is $12 \\neq 0$, so the pair becomes $(18, 12)$.";
        expect(prepareMath(line)).toBe(line);
        expect(prepareMath("$48 = 2^4 \\times 3$ and $18 = 2 \\times 3^2$")).toBe("$48 = 2^4 \\times 3$ and $18 = 2 \\times 3^2$");
    });

    it("still escapes prices next to a formula-looking word", () => {
        expect(prepareMath("from $5 to $10 = a deal")).toBe("from \\$5 to \\$10 = a deal");
        expect(prepareMath("$5 each, total $")).toBe("\\$5 each, total $");
    });

    it("leaves code alone", () => {
        expect(prepareMath("run `echo $5 \\(x\\)` now")).toBe("run `echo $5 \\(x\\)` now");
        expect(prepareMath("```sh\nexport A=$1\n```\n$9")).toBe("```sh\nexport A=$1\n```\n\\$9");
    });
});
