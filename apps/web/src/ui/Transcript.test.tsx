import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { MarkdownText } from "./Transcript";

describe("MarkdownText code blocks", () => {
    it("gives a fenced code block a copy button", () => {
        const html = renderToStaticMarkup(<MarkdownText text={"```sh\necho hi\n```"} />);
        expect(html).toContain('<div class="md-code-head"><span>sh</span><button type="button" class="link-copy md-code-copy"');
        expect(html).toContain('<pre><code class="hljs language-sh"><span class="hljs-built_in">echo</span> hi');
        expect(html).toContain('aria-label="Copy"');
    });

    it("leaves the language label empty when the fence names none", () => {
        const html = renderToStaticMarkup(<MarkdownText text={"```\nplain\n```"} />);
        expect(html).toContain('<div class="md-code-head"><span></span>');
    });

    it("colors code when the fence names a language", () => {
        const html = renderToStaticMarkup(<MarkdownText text={"```c\n#include <stdio.h>\nint x = 3; // three\n```"} />);
        expect(html).toContain('<span class="hljs-meta">');
        expect(html).toContain('<span class="hljs-type">int</span>');
        expect(html).toContain('<span class="hljs-number">3</span>');
        expect(html).toContain('<span class="hljs-comment">// three</span>');
    });

    it("leaves unnamed and unknown languages plain", () => {
        expect(renderToStaticMarkup(<MarkdownText text={"```\nint x = 3;\n```"} />)).not.toContain("hljs-");
        const html = renderToStaticMarkup(<MarkdownText text={"```nosuchlang\nint x = 3;\n```"} />);
        expect(html).not.toContain("hljs-");
        expect(html).toContain("<span>nosuchlang</span>");
    });

    it("leaves inline code without one", () => {
        const html = renderToStaticMarkup(<MarkdownText text={"run `ls` now"} />);
        expect(html).toContain("<code>ls</code>");
        expect(html).not.toContain("md-code");
    });
});
