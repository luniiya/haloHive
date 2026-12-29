import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { beforeEach, expect, it, vi } from "vitest";

import { PhoneNav } from "./PhoneNav";

const state = vi.hoisted(() => ({ sessions: {}, automationCount: 0, sidebarTab: "sessions" }));
vi.mock("@/store/store", () => ({ useStore: (select: (s: typeof state) => unknown) => select(state), loadAutomationCount: vi.fn(), setSidebarTab: vi.fn() }));
vi.mock("@/store/accountSettings", () => ({ useAccountSettings: () => ({ settings: {}, error: null, save: vi.fn() }) }));
vi.mock("./InboxScreen", () => ({ useMarkAllRead: () => ({ count: 0, busy: false, failed: false, markAll: vi.fn() }) }));

const render = (path = "/") => renderToStaticMarkup(<MemoryRouter initialEntries={[path]}><PhoneNav /></MemoryRouter>);

beforeEach(() => {
    state.sessions = {};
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

it.each(["/", "/hive", "/settings", "/automations", "/inbox"])("puts the bell before the pill on %s", (path) => {
    const html = render(path);
    const [left, rest] = html.split("<nav");
    expect(left).toContain('href="/inbox"');
    expect(left?.includes('aria-current="page"')).toBe(path === "/inbox");
    expect(rest).not.toContain('href="/inbox"');
    expect(html).not.toContain('href="/machines"');
    expect(html).not.toContain("dot-badge");
});

it("shows unread notifications and keeps mark all read on the inbox", () => {
    state.sessions = { one: { id: "one", active: true, archivedAt: null, latestReadyEventSeq: 2 } };
    const html = render("/inbox");
    expect(html).toMatch(/aria-label="[^"]+ \(1\)"[^>]*data-testid="phone-nav-inbox".*dot-badge/);
    expect(html).toContain('data-testid="phone-mark-all-read"');
    expect(html).not.toContain('aria-pressed="true"');
});

it("returns from Machines to Settings in place of the bell", () => {
    const html = render("/machines");
    expect(html).toMatch(/data-testid="page-back"[^>]*href="\/settings"/);
    expect(html).not.toContain("phone-nav-inbox");
    expect(html).toContain("phone-add-machine");
});
