// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import type { MachineRow } from "@/api/machines";
import { detectAgents, ensureSession, loadMachines, machineCall, patchMetadata, setSidebarTab, spawnSession } from "@/store/store";
import { NewChatScreen } from "./NewChatScreen";

const state = vi.hoisted(() => ({ machines: null as MachineRow[] | null }));
vi.mock("@/store/store", () => ({
    useStore: (select: (s: typeof state) => unknown) => select(state),
    loadMachines: vi.fn(),
    detectAgents: vi.fn(),
    machineCall: vi.fn(),
    spawnSession: vi.fn(),
    ensureSession: vi.fn(),
    patchMetadata: vi.fn(),
    setSidebarTab: vi.fn(),
}));
vi.mock("@/store/accountSettings", () => ({ useAccountSettings: () => ({ settings: {}, error: null, save: vi.fn() }) }));
vi.mock("./ModelPicker", () => ({ ModelPicker: () => null }));

const machine = (id: string, online: boolean, homeDir: string | null): MachineRow => ({
    id, metadata: JSON.stringify({ host: id, ...(homeDir ? { homeDir } : {}) }), metadataVersion: 1, daemonState: null, active: online, activeAt: 1, revokedAt: null, replacedByMachineId: null,
});

let el: HTMLDivElement;
let root: Root;
const mount = () =>
    act(async () => {
        root.render(
            <MemoryRouter initialEntries={["/chat/new"]}>
                <Routes>
                    <Route path="/chat/new" element={<NewChatScreen />} />
                    <Route path="/s/:id" element={<div data-testid="session-screen" />} />
                </Routes>
            </MemoryRouter>,
        );
    });
const $ = (testId: string) => el.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
const click = (testId: string) => act(async () => $(testId)!.click());
const type = (testId: string, value: string) =>
    act(() => {
        const input = $(testId) as HTMLInputElement;
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
        input.dispatchEvent(new Event("input", { bubbles: true }));
    });

beforeEach(() => {
    vi.resetAllMocks();
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) });
    vi.mocked(loadMachines).mockResolvedValue(undefined);
    vi.mocked(detectAgents).mockResolvedValue(["claude", "codex"]);
    vi.mocked(machineCall).mockResolvedValue(null);
    vi.mocked(ensureSession).mockResolvedValue(undefined);
    vi.mocked(patchMetadata).mockResolvedValue(undefined);
    state.machines = [machine("old", false, "/home/user"), machine("box", true, "/home/user")];
    el = document.createElement("div");
    document.body.append(el);
    root = createRoot(el);
});
afterEach(() => {
    act(() => root.unmount());
    el.remove();
    vi.unstubAllGlobals();
});

it("asks only for machine, agent and an optional title: no folder", async () => {
    await mount();
    expect($("folder")).toBeNull();
    expect($("machine-box")?.getAttribute("aria-checked")).toBe("true");
    expect($("agent-claude")?.getAttribute("aria-checked")).toBe("true");
    expect($("agent-codex")).not.toBeNull();
    expect($("chat-title")).not.toBeNull();
    expect(($("start-chat") as HTMLButtonElement).disabled).toBe(false);
});

it("starts the chat in its own folder, names it and opens it with the Chat tab selected", async () => {
    vi.mocked(spawnSession).mockResolvedValue({ kind: "started", sessionId: "sid-1" });
    await mount();
    await click("agent-codex");
    await type("chat-title", "Dinner ideas");
    await click("start-chat");

    expect(spawnSession).toHaveBeenCalledTimes(1);
    const [machineId, request] = vi.mocked(spawnSession).mock.calls[0]!;
    expect(machineId).toBe("box");
    expect(request).toMatchObject({ agentId: "codex", approveNewDirectory: true, firstInput: null });
    expect(request.directory).toMatch(/^\/home\/user\/\.config\/lmchattydata\/chat-\d{8}-\d{4}-[0-9a-z]{4}$/);
    expect(setSidebarTab).toHaveBeenCalledWith("chats");
    expect(ensureSession).toHaveBeenCalledWith("sid-1");
    expect(patchMetadata).toHaveBeenCalledWith("sid-1", expect.any(Function));
    expect(vi.mocked(patchMetadata).mock.calls[0]![1]({ path: "/x" })).toMatchObject({ summary: { text: "Dinner ideas" } });
    expect($("session-screen")).not.toBeNull();
});

it("leaves the title to the agent when none is given, and shows a failed start", async () => {
    vi.mocked(spawnSession).mockResolvedValueOnce({ kind: "error", message: "no claude" });
    await mount();
    await click("start-chat");
    expect(el.querySelector('[role="alert"]')?.textContent).toBe("no claude");
    expect(patchMetadata).not.toHaveBeenCalled();
    expect($("session-screen")).toBeNull();
});

it("cannot start on a machine that has not reported its home folder", async () => {
    state.machines = [machine("box", true, null)];
    await mount();
    expect($("chat-no-home")).not.toBeNull();
    expect(($("start-chat") as HTMLButtonElement).disabled).toBe(true);
});
