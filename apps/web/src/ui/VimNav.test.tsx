// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter, useLocation } from "react-router";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { setSidebarTab } from "@/store/store";
import { SettingsScreen } from "./SettingsScreen";
import { Composer } from "./Composer";
import { useVim } from "./useVim";
import { VimNav } from "./VimNav";

vi.mock("@/store/accountSettings", () => ({ useAccountSettings: () => ({ settings: {} }) }));
vi.mock("@/store/store", () => ({ setSidebarTab: vi.fn(), useStore: () => false }));

let root: Root;
let host: HTMLDivElement;
const send = vi.fn();
function Workspace() {
    const enabled = useVim();
    return <>
        {enabled && <VimNav phone={false} revealSidebar={() => {}} />}
        <output>{useLocation().pathname}</output>
        <aside className="sidebar"><input type="search" /><button className="session-item" /><button className="session-item" /></aside>
        <section className="main"><div className="scroller" /></section>
        <div contentEditable />
        <Composer sessionId="test" onSend={send} />
    </>;
}
function render(settings = false) {
    act(() => root.render(<MemoryRouter>{settings ? <SettingsScreen /> : <Workspace />}</MemoryRouter>));
}
function press(key: string, extra?: KeyboardEventInit) {
    const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...extra });
    act(() => { document.activeElement!.dispatchEvent(event); });
    return event.defaultPrevented;
}
const field = () => host.querySelector("textarea")!;
beforeEach(() => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    localStorage.setItem("halohive.vim", "1");
    sessionStorage.setItem("halohive.draft.test", "abc def\nxyz");
});
afterEach(() => {
    act(() => root.unmount());
    host.remove();
    localStorage.clear();
    sessionStorage.clear();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
});

it("defaults off, opts in from Settings and persists both choices", () => {
    localStorage.clear();
    render();
    for (const key of ["?", "g", "i", ":", "f", "j"]) expect(press(key)).toBe(false);
    expect(host.querySelector(".vim-mode")).toBeNull();
    render(true);
    const toggle = () => host.querySelector<HTMLButtonElement>('[role="switch"]')!;
    expect(toggle().getAttribute("aria-checked")).toBe("false");
    act(() => toggle().click());
    render();
    expect(press("i")).toBe(true);
    render(true);
    expect(toggle().getAttribute("aria-checked")).toBe("true");
    act(() => toggle().click());
    render();
    expect(press("i")).toBe(false);
});

it("moves within transcripts and focused lists", () => {
    render();
    const scroll = host.querySelector(".scroller")!;
    Object.defineProperty(scroll, "scrollHeight", { value: 500 });
    press("G");
    press("k");
    expect(scroll.scrollTop).toBe(420);
    press("g"); press("g");
    expect(scroll.scrollTop).toBe(0);
    const rows = host.querySelectorAll("button.session-item");
    host.querySelector("input")!.focus();
    press("Escape");
    (rows[0] as HTMLElement).focus();
    press("j");
    expect(document.activeElement).toBe(rows[1]);
    press("k");
    expect(document.activeElement).toBe(rows[0]);
});

it("routes chords and ignores modified, composing and editable keys", () => {
    render();
    for (const [key, tab] of [["c", "chats"], ["s", "sessions"], ["p", "projects"]] as const) {
        press("g"); press(key);
        expect(setSidebarTab).toHaveBeenLastCalledWith(tab);
    }
    for (const [key, path] of [["h", "/hive"], [",", "/settings"], ["n", "/inbox"]] as const) {
        press("g"); press(key);
        expect(host.querySelector("output")?.textContent).toBe(path);
    }
    for (const extra of [{ ctrlKey: true }, { metaKey: true }, { altKey: true }, { isComposing: true }]) expect(press("f", extra)).toBe(false);
    press("/");
    expect(document.activeElement).toBe(host.querySelector("input"));
    for (const el of [host.querySelector("input")!, host.querySelector<HTMLElement>("[contenteditable]")!]) {
        el.focus();
        for (const key of ["?", "f", "g", ":", "/"]) expect(press(key)).toBe(false);
        press("Escape");
        expect(document.activeElement).not.toBe(el);
    }
});

it("shows hints just for visible targets and activates the matched one", () => {
    render();
    const button = host.querySelector("button")!;
    const click = vi.fn();
    button.onclick = click;
    vi.spyOn(button, "getBoundingClientRect").mockReturnValue(new DOMRect(5, 5, 30, 30));
    Object.defineProperty(document, "elementFromPoint", { configurable: true, value: () => button });
    press("f");
    expect(document.querySelector(".vim-hint")?.textContent).toBe("a");
    press("Escape");
    expect(document.querySelector(".vim-hint")).toBeNull();
    press("f"); press("a");
    expect(click).toHaveBeenCalledOnce();
});

it("opens help and runs commands without treating command text as shortcuts", () => {
    render();
    press("?");
    expect(host.querySelector("dialog")?.textContent).toContain(":newchat");
    act(() => { host.querySelector("dialog")!.dispatchEvent(new Event("cancel")); });
    press(":");
    const input = host.querySelector<HTMLInputElement>('[name="command"]')!;
    input.focus();
    expect(press("i")).toBe(false);
    input.value = "newchat";
    act(() => { input.form!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); });
    expect(host.querySelector("output")?.textContent).toBe("/chat/new");
    expect(host.querySelector("dialog")).toBeNull();
});

it("edits and undoes drafts in Normal, returns to Insert, then leaves with two Escapes", () => {
    render();
    press("i");
    expect(document.activeElement).toBe(field());
    expect(press("j")).toBe(false);
    press("Escape");
    expect(document.activeElement).toBe(field());
    expect(host.querySelector(".vim-mode")?.textContent).toBe("NORMAL");
    press("g"); press("g"); press("d"); press("w");
    expect(field().value).toBe("def\nxyz");
    press("u"); press("d"); press("d");
    expect(field().value).toBe("xyz");
    press("A");
    expect(field().selectionStart).toBe(3);
    expect(host.querySelector(".vim-mode")?.textContent).toBe("INSERT");
    press("Escape"); press("Escape");
    expect(document.activeElement).not.toBe(field());
    press("i"); press("Escape"); press("Enter");
    expect(send).toHaveBeenCalledWith("xyz", []);
});

it.each(["(pointer: coarse)", "(max-width: 640px)"])("leaves typing native on %s", query => {
    vi.stubGlobal("matchMedia", (q: string) => ({ matches: q === query, addEventListener() {}, removeEventListener() {} }));
    render();
    expect(host.querySelector(".vim-mode")).toBeNull();
    act(() => field().focus());
    expect(press("Escape")).toBe(false);
    expect(document.activeElement).toBe(field());
    expect(press("x")).toBe(false);
    expect(field().value).toBe("abc def\nxyz");
});

it("closes the underlying dialog with :q", () => {
    render();
    const modal = document.createElement("dialog");
    modal.open = true;
    const cancel = vi.fn();
    modal.addEventListener("cancel", cancel);
    host.append(modal);
    press(":");
    const input = host.querySelector<HTMLInputElement>('[name="command"]')!;
    input.value = "q";
    act(() => { input.form!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); });
    expect(cancel).toHaveBeenCalledOnce();
});

it("groups Insert typing and a change into a single undo step", () => {
    render();
    press("i"); press("Escape"); press("g"); press("g"); press("C");
    const el = field();
    const change = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!;
    act(() => {
        change.call(el, "replacement\nxyz");
        el.dispatchEvent(new Event("input", { bubbles: true }));
    });
    press("Escape"); press("u");
    expect(el.value).toBe("abc def\nxyz");
    expect(sessionStorage.getItem("halohive.draft.test")).toBe(el.value);
});
