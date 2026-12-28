// @vitest-environment jsdom
import { act, StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { sessionsApi, type SessionRow } from "@/api/sessions";
import { t } from "@/i18n";
import { unarchiveSession } from "@/store/store";
import { ArchivedScreen } from "./ArchivedScreen";

vi.mock("@/api/sessions", () => ({ sessionsApi: { archived: vi.fn() } }));
vi.mock("@/store/store", () => ({ unarchiveSession: vi.fn() }));
vi.mock("./Shell", () => ({ useNow: () => 100 }));
vi.mock("./NewSessionScreen", () => ({ agentName: (id: string) => id }));

const request = vi.mocked(sessionsApi.archived);
const page = (ids: string[], nextCursor: string | null = null) => ({
    sessions: ids.map((id) => ({ id, updatedAt: 100, metadata: JSON.stringify({ flavor: id }) } as SessionRow)),
    nextCursor, hasNext: !!nextCursor,
});
let el: HTMLDivElement;
let root: Root;
let intersect: (visible: boolean) => void;
const disconnect = vi.fn();
const mount = () => act(async () => {
    root.render(<StrictMode><MemoryRouter><ArchivedScreen /></MemoryRouter></StrictMode>);
});
const click = (selector: string) => act(async () => el.querySelector<HTMLButtonElement>(selector)!.click());

beforeEach(() => {
    vi.resetAllMocks();
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    vi.stubGlobal("IntersectionObserver", class {
        constructor(callback: (entries: { isIntersecting: boolean }[]) => void, options: IntersectionObserverInit) {
            expect(options.root).toBe(el.querySelector(".archive-page"));
            intersect = (visible) => callback([{ isIntersecting: visible }]);
        }
        observe(target: Element) { expect(target).toBe(el.querySelector(".archive-tail")); }
        disconnect = disconnect;
    });
    el = document.createElement("div");
    document.body.append(el);
    root = createRoot(el);
});
afterEach(() => {
    act(() => root.unmount());
    el.remove();
    vi.unstubAllGlobals();
});

it("loads once in StrictMode, serializes intersections and ignores stale callbacks after exhaustion", async () => {
    request.mockResolvedValueOnce(page(["a"], "next")).mockResolvedValueOnce(page(["a", "b"]));
    await mount();
    await act(async () => intersect(false));
    expect(request).toHaveBeenCalledTimes(1);
    await act(async () => { intersect(true); intersect(true); });
    expect(request).toHaveBeenLastCalledWith("next");
    expect(el.querySelectorAll(".archived-row")).toHaveLength(2);
    expect(el.querySelector("a[data-testid=row-b]")?.getAttribute("href")).toBe("/s/b");
    expect(el.textContent).toContain(t("archiveEnd"));
    expect(disconnect).toHaveBeenCalled();
    await act(async () => intersect(true));
    expect(request).toHaveBeenCalledTimes(2);
});

it("retains rows and retries the failed cursor with the manual fallback", async () => {
    vi.stubGlobal("IntersectionObserver", undefined);
    request.mockResolvedValueOnce(page(["a"], "more")).mockRejectedValueOnce(Error()).mockResolvedValueOnce(page(["b"]));
    await mount();
    await click(".archive-tail button");
    expect(el.textContent).toContain(t("retry"));
    expect(el.querySelector("[data-testid=row-a]")).toBeTruthy();
    await click(".archive-tail button");
    expect(request.mock.calls).toEqual([[undefined], ["more"], ["more"]]);
    expect(el.textContent).toContain(t("archiveEnd"));
});

it("keeps observing after filtering and finds matches on later pages", async () => {
    request.mockResolvedValueOnce(page(["a"], "more")).mockResolvedValueOnce(page(["b"]));
    await mount();
    await act(async () => {
        const input = el.querySelector("input")!;
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "b");
        input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(el.querySelector(".archived-row")).toBeNull();
    expect(el.textContent).not.toContain(t("noMatches"));
    await act(async () => intersect(true));
    expect(el.querySelector("[data-testid=row-b]")).toBeTruthy();
});

it("keeps the row on a failed restore and removes it on success without refetching", async () => {
    request.mockResolvedValueOnce(page(["a"]));
    vi.mocked(unarchiveSession).mockRejectedValueOnce(Error()).mockResolvedValueOnce(undefined);
    await mount();
    await click("[data-testid=unarchive-a]");
    expect(el.querySelector("[role=alert]")).toBeTruthy();
    await click("[data-testid=unarchive-a]");
    expect(unarchiveSession).toHaveBeenCalledWith("a");
    expect(el.textContent).toContain(t("noArchived"));
    expect(request).toHaveBeenCalledTimes(1);
});
