import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { HiveShareCard } from "./HiveShareCard";

const render = (shared: boolean, url: string | null) => renderToStaticMarkup(<HiveShareCard shared={shared} url={url} busy={false} onShare={() => {}} onReplace={() => {}} />);

describe("HiveShareCard", () => {
    it("shows the link and asks nothing until replace is pressed", () => {
        const html = render(true, "https://x/hive/abc");
        expect(html).toContain('value="https://x/hive/abc"');
        expect(html).toContain("settings-office-share-replace");
        expect(html).not.toContain("share-replace-dialog");
    });

    it("is only the switch while not shared", () => {
        expect(render(false, null)).not.toContain("settings-office-share-replace");
    });
});
