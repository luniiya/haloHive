import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { AttachMenu } from "./AttachMenu";

describe("AttachMenu", () => {
    const html = renderToStaticMarkup(<AttachMenu onFiles={() => undefined} />);

    it("is a closed + button with a menu popup", () => {
        expect(html).toContain('data-testid="attach"');
        expect(html).toContain('aria-haspopup="menu"');
        expect(html).toContain('aria-expanded="false"');
        expect(html).not.toContain('role="menu"');
    });

    it("has a photo picker (image/*, for the Android gallery/camera) and a plain file picker", () => {
        expect(html).toMatch(/<input[^>]*accept="image\/\*"[^>]*data-testid="attach-photos-input"/);
        expect(html).toMatch(/<input(?![^>]*accept)[^>]*data-testid="attach-input"/);
    });
});
