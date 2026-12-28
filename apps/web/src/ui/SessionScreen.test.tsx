// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { SessionScreen } from "./SessionScreen";

vi.mock("@/store/store", async (importOriginal) => {
    const store = await importOriginal<typeof import("@/store/store")>();
    const state = {
        ...store.getState(),
        sessions: { demo: { id: "demo", active: true, metadata: JSON.stringify({ machineId: "m" }) } },
        machines: [{ id: "m", metadata: JSON.stringify({ daemonTerminalEnabled: true }) }],
    };
    return { ...store, openTranscript: async () => {}, useStore: (select: (s: typeof state) => unknown) => select(state) };
});
vi.mock("./WorkspacePanel", async (importOriginal) => ({
    ...await importOriginal<typeof import("./WorkspacePanel")>(),
    WorkspacePanel: () => <div data-testid="panel" />,
}));
vi.mock("./TerminalDock", () => ({
    TerminalDock: ({ onClose }: { onClose: () => void }) => <button data-testid="close" onClick={onClose} />,
}));

let box: HTMLElement;
let root: Root;
const find = (id: string) => box.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const click = (id: string) => act(async () => find(id)!.click());
const mount = (query = "") => act(async () => root.render(
    <MemoryRouter initialEntries={["/demo" + query]}>
        <Routes><Route path="/:id" element={<SessionScreen />} /></Routes>
    </MemoryRouter>,
));

beforeEach(() => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
    box = document.createElement("div");
    root = createRoot(box);
});

afterEach(async () => {
    await act(async () => root.unmount());
    vi.unstubAllGlobals();
});

it.each(["open", "tab"])("switches the %s controls between chat, Live CLI and Git", async (prefix) => {
    await mount();
    const select = (name: string) => click(prefix + "-" + name);
    const chat = () => Array.from(box.querySelectorAll<HTMLElement>(".scroller-wrap, .composer-wrap"), (el) => el.style.display);
    expect(find("close")).toBeNull();
    await select("terminal");
    expect(chat()).toEqual(["none", "none"]);
    await select("terminal");
    await click("close");
    expect(chat()).toEqual(["", ""]);
    await select("terminal");
    await select("git");
    expect(find("close")).toBeNull();
    expect(find("panel")).toBeTruthy();
    await select("terminal");
    expect(find("panel")).toBeNull();
    expect(find("close")).toBeTruthy();
    await select("chat");
    expect(find("close")).toBeNull();
    expect(chat()).toEqual(["", ""]);
});

it("opens only the panel for legacy URLs requesting both views", async () => {
    await mount("?bottom=terminal&panel=git");
    expect(find("panel")).toBeTruthy();
    expect(find("close")).toBeNull();
});
