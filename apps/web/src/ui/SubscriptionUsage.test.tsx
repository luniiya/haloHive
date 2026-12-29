import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { Shell } from "./Shell";

const media = vi.hoisted(() => ({ phone: false }));
const state = vi.hoisted(() => ({
    sessions: {},
    sessionsLoaded: true,
    connected: true,
    org: null,
    sidebarTab: "sessions",
    subscriptions: ["a", "b"].map((id) => {
        const meter = { id: "seven_day", label: "Weekly", remainingPct: 40, resetAt: null, windowMs: null };
        return { id, agent: "claude", label: "", meters: [meter], rings: [meter] };
    }),
}));

vi.mock("@/store/store", () => ({
    useStore: (select: (s: typeof state) => unknown) => select(state),
    loadSubscriptions: vi.fn(),
    archiveSession: vi.fn(),
    setSidebarTab: vi.fn(),
}));
vi.mock("@/store/accountSettings", () => ({ useAccountSettings: () => ({ settings: {}, error: null, save: vi.fn() }) }));
vi.mock("./PhoneNav", () => ({ PhoneNav: () => null, useHasAutomations: () => false, useInboxCount: () => 0 }));
vi.mock("./useRouteMotion", () => ({ useRouteMotion: () => undefined }));
vi.mock("./ProjectsList", () => ({ ProjectsList: () => null, StoppedFold: () => null }));
vi.mock("./useMediaQuery", () => ({ PHONE: "phone", useMediaQuery: (q: string) => q === "phone" && media.phone }));

const render = () => {
    vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => undefined });
    return renderToStaticMarkup(
        <MemoryRouter>
            <Shell />
        </MemoryRouter>,
    );
};
const headOf = (html: string) => html.slice(html.indexOf("sidebar-head"), html.indexOf("session-list"));

beforeEach(() => {
    media.phone = false;
});

describe("usage wells in the shell", () => {
    it("sit in the sidebar foot on desktop", () => {
        const html = render();
        expect(html.split('data-testid="usage-wells"')).toHaveLength(2);
        expect(headOf(html)).not.toContain("usage-wells");
        expect(html).toContain("sidebar-foot");
    });

    it("sit beside the logo on a phone, once", () => {
        media.phone = true;
        const html = render();
        expect(html.split('data-testid="usage-wells"')).toHaveLength(2);
        expect(headOf(html)).toContain("usage-wells");
        expect(html).not.toContain("sidebar-foot");
    });
});
