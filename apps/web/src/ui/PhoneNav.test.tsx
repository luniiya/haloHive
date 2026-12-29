import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { beforeEach, expect, it, vi } from "vitest";

import { PhoneNav } from "./PhoneNav";

const state = vi.hoisted(() => ({ sessions: {}, automationCount: 0, sidebarTab: "sessions" }));
vi.mock("@/store/store", () => ({ useStore: (select: (s: typeof state) => unknown) => select(state), loadAutomationCount: vi.fn(), setSidebarTab: vi.fn() }));
vi.mock("@/store/accountSettings", () => ({ useAccountSettings: () => ({ settings: {}, error: null, save: vi.fn() }) }));
vi.mock("./InboxScreen", () => ({ useMarkAllRead: () => ({ count: 0, busy: false, failed: false, markAll: vi.fn() }) }));

const render = () => renderToStaticMarkup(<MemoryRouter initialEntries={["/"]}><PhoneNav /></MemoryRouter>);

beforeEach(() => {
    state.sidebarTab = "sessions";
});

it("puts Chat beside Sessions in the phone bar", () => {
    const html = render();
    expect(html.indexOf('data-testid="nav-chats"')).toBeGreaterThan(html.indexOf('data-testid="nav-sessions"'));
    expect(html).toMatch(/<a[^>]*data-testid="phone-new-session"[^>]*href="\/new"|<a[^>]*href="\/new"[^>]*data-testid="phone-new-session"/);
});

it("starts a chat from the + bubble while Chat is open", () => {
    state.sidebarTab = "chats";
    const html = render();
    expect(html).toMatch(/aria-pressed="true"[^>]*data-testid="nav-chats"/);
    expect(html).toContain('href="/chat/new"');
    expect(html).not.toContain('data-testid="phone-new-session"');
});

it("leaves Notifications out of the bottom bar and keeps mark all read on the inbox", () => {
    expect(render()).not.toContain('href="/inbox"');
    const html = renderToStaticMarkup(<MemoryRouter initialEntries={["/inbox"]}><PhoneNav /></MemoryRouter>);
    expect(html).toContain('data-testid="phone-mark-all-read"');
    expect(html).not.toContain('aria-pressed="true"');
});
