import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.stubGlobal("sessionStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} });
vi.mock("@/store/accountSettings", () => ({ useAccountSettings: () => ({ settings: {} }) }));

import { Composer } from "./Composer";

const render = (props: Partial<Parameters<typeof Composer>[0]>) =>
    renderToStaticMarkup(<Composer sessionId="s1" onSend={() => {}} {...props} />);

describe("Composer background button", () => {
    it("sits beside Stop while the agent works", () => {
        const html = render({ onStop: () => {}, onBackground: () => {} });
        expect(html).toContain('data-testid="to-background"');
        expect(html).toContain('data-testid="stop"');
        expect(html).toContain("Ctrl+B");
    });

    it("is absent when the session cannot background", () => {
        expect(render({ onStop: () => {} })).not.toContain("to-background");
    });

    it("is absent when the agent is idle", () => {
        expect(render({ onBackground: () => {} })).not.toContain("to-background");
    });
});
