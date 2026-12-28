// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { RpcCallError } from "@/api/socket";
import { sessionRpc } from "@/store/store";
import { TerminalDock } from "./TerminalDock";

const screen = vi.hoisted(() => ({ resize: () => {}, rows: 30, type: (_: string) => {} }));
vi.mock("@/store/store", () => ({ sessionRpc: vi.fn() }));
vi.mock("@xterm/addon-fit", () => ({ FitAddon: class { fit() {} } }));
vi.mock("@xterm/xterm", () => ({
    Terminal: class {
        cols = 100;
        get rows() { return screen.rows; }
        options = {};
        loadAddon() {}
        open() {}
        write() {}
        reset() {}
        focus() {}
        blur() {}
        dispose() {}
        onData(fn: (d: string) => void) {
            screen.type = fn;
            return { dispose() {} };
        }
    },
}));

const TUI = { t: "data", data: "\x1b[?1049h agent" };
const exit = (exitCode: number) => ({ t: "exit", exitCode, signal: null });

let root: Root;
let box: HTMLElement;
/** Terminals the fake daemon opened, and what each still has to stream. */
let streams: Record<string, unknown[]>;

const calls = (method: string) => vi.mocked(sessionRpc).mock.calls.filter((c) => c[1] === `daemon.terminal.${method}`).map((c) => c[2] as Record<string, unknown>);
const badge = () => box.querySelector('[data-testid="terminal-mode"]');
const settle = () => act(async () => void (await vi.advanceTimersByTimeAsync(300)));
const mount = async (active = true) => {
    await act(async () => root.render(<TerminalDock sid="s" machineId="m" cwd="/work/app" active={active} onClose={() => {}} />));
    await settle();
};

beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    screen.rows = 30;
    vi.stubGlobal("ResizeObserver", class {
        constructor(callback: () => void) { screen.resize = callback; }
        observe() {}
        disconnect() {}
    });
    vi.stubGlobal("localStorage", { getItem: () => null, setItem() {} });
    streams = { attach: [], shell: [] };
    vi.mocked(sessionRpc).mockImplementation(async (_scope, method, params) => {
        const p = params as { launch?: unknown; terminalId?: string };
        if (/ensure|restart/.test(method)) return { ok: true, terminalId: p.launch ? "attach" : "shell" };
        if (/read/.test(method)) return { ok: true, events: streams[p.terminalId!]!.splice(0), nextCursor: 1 };
        return { ok: true };
    });
    box = document.createElement("div");
    root = createRoot(box);
});

afterEach(async () => {
    await act(async () => root.unmount());
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.resetAllMocks();
});

it("attaches to the agent, sends keys to it and detaches when the tab is left", async () => {
    streams.attach!.push(TUI);
    await mount();
    expect(calls("restart")).toEqual([{ launch: { kind: "session_attach", sessionId: "s" }, cwd: "/work/app", cols: 100, rows: 30 }]);
    expect(badge()?.getAttribute("data-live")).toBe("true");
    screen.type("y");
    await settle();
    expect(calls("input")).toEqual([{ terminalId: "attach", data: "y" }]);
    await act(async () => root.render(null));
    expect(calls("close")).toEqual([{ terminalId: "attach" }]);
});

it("detaches when the page closes", async () => {
    streams.attach!.push(TUI);
    await mount();
    await act(async () => void window.dispatchEvent(new Event("pagehide")));
    expect(calls("close")).toEqual([{ terminalId: "attach" }]);
});

it("falls back to a shell in the folder, with the reason, when there is nothing to attach to", async () => {
    streams.attach!.push({ t: "data", data: "\x1b[31m✗\x1b[39m Started outside tmux.\r\n" }, exit(1));
    await mount();
    await settle();
    expect(calls("ensure")[0]).toMatchObject({ terminalKey: "session:s:terminal", cwd: "/work/app" });
    expect(badge()?.textContent).toBe("Shell in app");
    expect(box.querySelector('[data-testid="terminal-reason"]')?.textContent).toBe("Started outside tmux.");
});

it("falls back when the daemon doesn't know attach", async () => {
    vi.mocked(sessionRpc).mockRejectedValueOnce(new RpcCallError("terminal_invalid_request", "terminal_invalid_request"));
    await mount();
    expect(badge()?.textContent).toBe("Shell in app");
});

it("stays detached when a live agent ends, and never types into a shell", async () => {
    streams.attach!.push(TUI, exit(0));
    await mount();
    await settle();
    expect(calls("ensure")).toHaveLength(0);
    expect(box.textContent).toContain("Detached");
    screen.type("rm\r");
    await settle();
    expect(calls("input")).toEqual([]);
});

it("opens the shell directly for a stopped session and leaves it running", async () => {
    await mount(false);
    expect(calls("ensure")).toEqual([{ terminalKey: "session:s:terminal", cwd: "/work/app", cols: 100, rows: 30 }]);
    expect(box.querySelector('[data-testid="terminal-switch"]')).toBeNull();
    await act(async () => root.render(null));
    expect(calls("close")).toEqual([]);
});

function pendingAttach() {
    let finish!: (result: { terminalId: string }) => void;
    vi.mocked(sessionRpc).mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }));
    return finish;
}

it("uses the latest fitted grid when the pane changes during attach", async () => {
    const finish = pendingAttach();
    await mount();
    expect(box.querySelector('[role="separator"]')).toBeNull();
    screen.rows = 54;
    screen.resize();
    await settle();
    finish({ terminalId: "attach" });
    await settle();
    expect(calls("resize")).toEqual([{ terminalId: "attach", cols: 100, rows: 54 }]);
    screen.rows = 40;
    screen.resize();
    await settle();
    expect(calls("resize").at(-1)).toMatchObject({ rows: 40 });
});

it("detaches a late attach response after returning to chat", async () => {
    const finish = pendingAttach();
    await mount();
    await act(async () => root.render(null));
    finish({ terminalId: "late" });
    await settle();
    expect(calls("close")).toEqual([{ terminalId: "late" }]);
    expect(calls("resize")).toEqual([]);
});
