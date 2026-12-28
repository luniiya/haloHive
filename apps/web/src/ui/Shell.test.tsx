import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { expect, it, vi } from "vitest";

import { Shell } from "./Shell";

const state = vi.hoisted(() => ({ sessions: {}, sessionsLoaded: true, connected: true, org: null, sidebarTab: "sessions", subscriptions: [] }));
vi.mock("@/store/store", () => ({ useStore: (select: (s: typeof state) => unknown) => select(state), loadSubscriptions: vi.fn(), archiveSession: vi.fn(), setSidebarTab: vi.fn() }));
vi.mock("./PhoneNav", () => ({ PhoneNav: () => null, useHasAutomations: () => false, useInboxCount: () => 0 }));
vi.mock("./useRouteMotion", () => ({ useRouteMotion: () => undefined }));
vi.mock("./ProjectsList", () => ({ ProjectsList: () => null, StoppedFold: () => null }));

const statsLink = (path: string) => {
    vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => undefined });
    const html = renderToStaticMarkup(
        <MemoryRouter initialEntries={[path]}>
            <Shell />
        </MemoryRouter>,
    );
    return html.match(/<a[^>]*data-testid="nav-stats"[^>]*>/)?.[0] ?? "";
};

it("links to Statistics from the sidebar header, highlighted when open", () => {
    expect(statsLink("/")).toContain('href="/stats"');
    expect(statsLink("/")).not.toContain("aria-current");
    expect(statsLink("/stats")).toContain('aria-current="page"');
});
