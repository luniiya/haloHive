import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { AccountSettings } from "@/api/settings";
import type { SessionRow } from "@/api/sessions";
import { Shell } from "./Shell";

const media = vi.hoisted(() => ({ phone: false }));
vi.mock("./useMediaQuery", () => ({ PHONE: "phone", useMediaQuery: (q: string) => q === "phone" && media.phone }));
const state = vi.hoisted(() => ({ sessions: {} as Record<string, unknown>, sessionsLoaded: true, connected: true, org: null, sidebarTab: "sessions", subscriptions: [] }));
const account = vi.hoisted(() => ({ settings: {} as AccountSettings | null }));
vi.mock("@/store/store", () => ({ useStore: (select: (s: typeof state) => unknown) => select(state), loadSubscriptions: vi.fn(), archiveSession: vi.fn(), setSidebarTab: vi.fn() }));
vi.mock("@/store/accountSettings", () => ({ useAccountSettings: () => ({ settings: account.settings, error: null, save: vi.fn() }) }));
vi.mock("./PhoneNav", () => ({ PhoneNav: () => null, useHasAutomations: () => false }));
vi.mock("./useRouteMotion", () => ({ useRouteMotion: () => undefined }));
vi.mock("./ProjectsList", () => ({ ProjectsList: () => null, StoppedFold: () => null }));

const render = (path = "/") => {
    vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => undefined });
    return renderToStaticMarkup(
        <MemoryRouter initialEntries={[path]}>
            <Shell />
        </MemoryRouter>,
    );
};

const statsLink = (path: string) => render(path).match(/<a[^>]*data-testid="nav-stats"[^>]*>/)?.[0] ?? "";

const row = (id: string, path: string, title: string) =>
    ({ id, active: true, activeAt: 1, updatedAt: 1, archivedAt: null, metadata: JSON.stringify({ path, host: "box", homeDir: "/home/user", summary: { text: title } }) }) as unknown as SessionRow;

beforeEach(() => {
    media.phone = false;
    state.sidebarTab = "sessions";
    state.sessions = {};
    account.settings = {};
});

it("links to Statistics from the sidebar header, highlighted when open", () => {
    expect(statsLink("/")).toContain('href="/stats"');
    expect(statsLink("/")).not.toContain("aria-current");
    expect(statsLink("/stats")).toContain('aria-current="page"');
});

describe("Chat tab", () => {
    beforeEach(() => {
        state.sessions = { code: row("code", "/home/user/app", "Fix the build"), chat: row("chat", "/home/user/.config/lmchattydata/chat-1", "Dinner ideas") };
    });

    it("sits between Sessions and Projects", () => {
        const tabs = [...render().matchAll(/data-testid="tab-(\w+)"/g)].map((m) => m[1]);
        expect(tabs).toEqual(["sessions", "chats", "projects"]);
    });

    it("keeps chats out of the Sessions list, which starts sessions", () => {
        const html = render();
        expect(html).toContain('data-testid="row-code"');
        expect(html).not.toContain('data-testid="row-chat"');
        expect(html).toMatch(/<a[^>]*data-testid="new-session"[^>]*href="\/new"/);
    });

    it("lists only chats, without their folder, and starts a chat", () => {
        state.sidebarTab = "chats";
        const html = render();
        expect(html).toContain('data-testid="row-chat"');
        expect(html).toContain("Dinner ideas");
        expect(html).not.toContain('data-testid="row-code"');
        expect(html).not.toContain("lmchattydata");
        expect(html).toMatch(/<a[^>]*data-testid="new-chat"[^>]*href="\/chat\/new"/);
        expect(html).not.toContain('data-testid="new-session"');
    });

    it("says so when there are no chats", () => {
        state.sidebarTab = "chats";
        state.sessions = { code: row("code", "/home/user/app", "Fix the build") };
        expect(render()).toContain('data-testid="chats-empty"');
    });

    it("shows chats under Sessions too when the setting is on", () => {
        account.settings = { halohiveChatsWithSessions: true };
        const html = render();
        expect(html).toContain('data-testid="row-code"');
        expect(html).toContain('data-testid="row-chat"');
    });
});

describe("Notifications", () => {
    it.each(["/", "/hive", "/settings", "/automations", "/inbox"])("keeps the bell in the phone header on %s", (path) => {
        media.phone = true;
        const html = render(path);
        expect(html).toMatch(/<header[^>]*>.*data-testid="nav-inbox"[^>]*href="\/inbox".*<\/header>/);
        expect(html).not.toContain('data-testid="inbox-count"');
        expect(html.includes('aria-current="page"')).toBe(path === "/inbox");
    });

    it("shows a dot and includes the unread count in the phone bell label", () => {
        media.phone = true;
        state.sessions = { one: { ...row("one", "/app", "Test"), latestReadyEventSeq: 2 } };
        expect(render()).toMatch(/aria-label="[^"]+ \(1\)"[^>]*data-testid="nav-inbox".*data-testid="inbox-count"/);
    });

    it("keeps the desktop bell in the sidebar", () => {
        const html = render("/inbox");
        expect(html).toMatch(/<nav class="sidebar-actions".*data-testid="nav-inbox"[^>]*aria-current="page"/);
        expect(html).not.toContain("<header");
    });
});
