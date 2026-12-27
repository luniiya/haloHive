// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import type { SessionRow } from "@/api/sessions";
import { getState, loadOrganization } from "@/store/store";
import { SidebarLink } from "./SidebarLink";

const api = vi.hoisted(() => vi.fn());
vi.mock("@/api/http", async (importOriginal) => ({ ...await importOriginal<typeof import("@/api/http")>(), api }));

let root: Root;
const find = (selector: string) => document.querySelector<HTMLElement>(selector)!;
const rightClick = (selector = "a") => act(() => {
    const event = new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 1200, clientY: 900 });
    find(selector).dispatchEvent(event);
    expect(event.defaultPrevented).toBe(selector === "a");
});

beforeEach(() => {
    vi.resetAllMocks();
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    root = createRoot(document.body.appendChild(document.createElement("div")));
    const row = { id: "s1", active: true, archivedAt: null, metadata: "{}" } as SessionRow;
    act(() => root.render(<MemoryRouter><input /><SidebarLink row={row} pinned={false} to="/s/s1">Chat</SidebarLink></MemoryRouter>));
});

afterEach(() => {
    act(() => root.unmount());
    document.body.replaceChildren();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

it("limits interception to links, clamps at the edge and dismisses on Escape, outside press and scroll", () => {
    rightClick("input");
    expect(find('[role="menu"]')).toBeNull();
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(224);
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(180);
    for (const event of [new KeyboardEvent("keydown", { key: "Escape" }), new Event("pointerdown"), new Event("scroll")]) {
        rightClick();
        const menu = find('[role="menu"]');
        expect(menu.style.left).toBe(innerWidth - 232 + "px");
        expect(menu.style.top).toBe(innerHeight - 188 + "px");
        act(() => { document.dispatchEvent(event); });
        expect(find('[role="menu"]')).toBeNull();
    }
});

it("persists pin and unpin through the account API and reads back the snapshot on refresh", async () => {
    for (const pinned of [true, false]) {
        const pins = pinned ? [{ sessionId: "s1", pinnedAt: 1, sortKey: null }] : [];
        api.mockResolvedValueOnce({ pin: pins[0] ?? null }).mockResolvedValue({ snapshot: { pins } });
        rightClick();
        await act(async () => find(`[data-testid="action-${pinned ? "pin" : "unpin"}"]`).click());
        expect(api).toHaveBeenCalledWith("/v2/session-organization/pins/s1", { method: "PUT", body: { pinned } });
        expect(getState().org?.pins).toEqual(pins);
        await loadOrganization();
        expect(getState().org?.pins).toEqual(pins);
    }
});

it("opens rename from the mobile button", () => {
    act(() => find(".sidebar-more").click());
    act(() => find('[data-testid="action-rename"]').click());
    expect(find('[data-testid="rename-input"]')).toBeTruthy();
});

it("requires confirmation before stopping and archiving", () => {
    rightClick();
    act(() => find('[data-testid="action-archive"]').click());
    expect(find('[data-testid="confirm-archive"]')).toBeTruthy();
    expect(api).not.toHaveBeenCalled();
});

it("copies the targeted id and shows feedback", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    rightClick();
    await act(async () => find('[data-testid="action-copyId"]').click());
    expect(writeText).toHaveBeenCalledWith("s1");
    expect(find('[data-testid="action-copyId"]').textContent).toBe("Copied");
});
