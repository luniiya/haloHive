// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { SessionRow } from "@/api/sessions";
import { t } from "@/i18n";
import { withBackendEnabled } from "@/sessions/providerSettingsModel";
import { directCandidates, directPage, openTranscript, resumeSession } from "@/store/store";
import { SessionLink } from "./Shell";
import { SessionScreen } from "./SessionScreen";

const path = "/home/user/.config/lmchattydata/deadbeef/Ideas";
const raw = { role: "user", content: { type: "text", text: "Earlier question" } };
const message = { id: "first", seq: 1, content: { t: "plain", v: raw } };
const state = vi.hoisted(() => ({
    sessions: { chat: {} as SessionRow },
    transcripts: { chat: { loaded: true, messages: [] as unknown[], pending: [] } },
    machines: [{ id: "m", active: true, activeAt: 1 }, { id: "other", active: true, activeAt: 2 }], connected: true,
}));

vi.mock("./TerminalDock", () => ({ TerminalDock: () => null }));
vi.mock("@/store/accountSettings", () => ({ useAccountSettings: () => ({ settings: withBackendEnabled({}, "kimi", false) }) }));
vi.mock("@/store/store", async (original) => ({
    ...await original<typeof import("@/store/store")>(),
    useStore: (select: (s: typeof state) => unknown) => select(state),
    openTranscript: vi.fn(async () => {}),
    markViewed: vi.fn(),
    detectAgents: async (id: string) => id === "other" ? ["codex", "gemini"] : ["claude", "codex", "kimi", "agy"],
    resumeSession: vi.fn(),
    directPage: vi.fn(),
    directCandidates: vi.fn(),
    sendMessage: async (_id: string, _text: string, before: () => Promise<void>) => before(),
    patchMetadata: async (_id: string, change: (m: object) => object) => {
        const row = state.sessions.chat;
        row.metadata = JSON.stringify(change(JSON.parse(row.metadata!)));
    },
}));

let box: HTMLElement;
let root: Root;
const button = (selector: string) => box.querySelector<HTMLButtonElement>(selector)!;
const click = (selector: string) => act(async () => button(selector).click());
const type = (selector: string, value: string) => act(async () => {
    const el = box.querySelector(selector)!;
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value")!.set!.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
});

beforeEach(() => {
    vi.clearAllMocks();
    for (const machine of state.machines) machine.active = true;
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    vi.stubGlobal("CSS", { escape: String });
    vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
    box = document.createElement("div");
    document.body.append(box);
    root = createRoot(box);
    state.sessions.chat = { id: "chat", active: false, metadata: JSON.stringify({
        kind: "chat", machineId: "m", flavor: "claude", name: "Ideas", path, pinned: true,
    }) } as SessionRow;
    state.transcripts.chat.messages = [message];
});

afterEach(async () => {
    await act(async () => root.unmount());
    box.remove();
    vi.unstubAllGlobals();
});

async function open() {
    await act(async () => root.render(
        <MemoryRouter>
            <Routes>
                <Route path="/" element={<SessionLink row={state.sessions.chat} now={1} />} />
                <Route path="/s/:id" element={<SessionScreen />} />
            </Routes>
        </MemoryRouter>,
    ));
    await click('[data-testid="row-chat"]');
}

async function send() {
    await type("textarea", "Continue");
    await click("button.send");
}

type Picker = "machine" | "agent";
const picker = (label: Picker) => box.querySelector<HTMLButtonElement>(`[role="combobox"][aria-label="${t(label)}"]`)!;
const chosen = (label: Picker) => picker(label).dataset.value;
async function optionsOf(label: Picker) {
    await act(async () => picker(label).click());
    const values = Array.from(document.querySelectorAll<HTMLElement>('[role="listbox"] [role="option"]'), (o) => o.dataset.value);
    await act(async () => picker(label).click());
    return values;
}
async function choose(label: Picker, value: string) {
    await act(async () => picker(label).click());
    await act(async () => document.querySelector<HTMLElement>(`[role="option"][data-value="${value}"]`)!.click());
}

it("pairs machine and harness controls and sends with the new machine's selected harness", async () => {
    await open();
    expect(chosen("machine")).toBe("m");
    expect(picker("machine").nextElementSibling).toBe(picker("agent"));
    await choose("machine", "other");
    expect(await optionsOf("agent")).toEqual(["codex", "gemini"]);
    await choose("agent", "gemini");
    await send();
    expect(resumeSession).toHaveBeenCalledWith(expect.objectContaining({
        machineId: "other",
        params: expect.objectContaining({ backendTarget: { kind: "builtInAgent", agentId: "gemini" } }),
    }));
});

it("falls back to an online machine when the original is offline", async () => {
    state.machines[0]!.active = false;
    await open();
    expect(chosen("machine")).toBe("other");
    expect(chosen("agent")).toBe("codex");
    await act(async () => picker("machine").click());
    const offline = document.querySelector<HTMLElement>('[role="option"][data-value="m"]')!;
    expect(offline.getAttribute("aria-disabled")).toBe("true");
    await act(async () => offline.click());
    expect(chosen("machine")).toBe("other");
});

it("keeps the controls visible and blocks sending while all machines are offline", async () => {
    for (const machine of state.machines) machine.active = false;
    await open();
    await type("textarea", "Continue");
    expect(picker("machine").disabled).toBe(true);
    expect(button("button.send").disabled).toBe(true);
});

it("drops the original import when the chosen machine has no matching transcript", async () => {
    state.transcripts.chat.messages = [];
    vi.mocked(directCandidates)
        .mockResolvedValueOnce({ candidates: [{ remoteSessionId: "old", updatedAtMs: 1, details: { cwd: path } }] })
        .mockResolvedValueOnce({ candidates: [] });
    vi.mocked(directPage).mockResolvedValue({ items: [{ id: "original", raw, createdAtMs: 1 }] });
    await open();
    await choose("machine", "other");
    expect(vi.mocked(directCandidates).mock.lastCall?.[0]).toBe("other");
    expect(box.textContent).not.toContain("Earlier question");
    await send();
    expect(vi.mocked(resumeSession).mock.calls[0]![0].params).not.toHaveProperty("resume");
    expect(JSON.parse(state.sessions.chat.metadata!)).not.toHaveProperty("chatHistory");
});

it("opens synced history immediately and resumes the same chat with a different enabled harness", async () => {
    await open();
    expect(openTranscript).toHaveBeenCalledWith("chat");
    expect(box.textContent).toContain("Earlier question");
    expect(directCandidates).not.toHaveBeenCalled();
    expect(resumeSession).not.toHaveBeenCalled();
    expect(await optionsOf("agent")).toEqual(["claude", "codex", "agy"]);
    await choose("agent", "agy");
    await send();
    expect(resumeSession).toHaveBeenCalledWith({
        kind: "resumable", machineId: "m",
        params: { type: "resume-session", sessionId: "chat", directory: path, backendTarget: { kind: "builtInAgent", agentId: "agy" } },
    });
});

it("finds an imported transcript by exact folder across pages and restores its provider ID", async () => {
    state.transcripts.chat.messages = [];
    vi.mocked(directCandidates)
        .mockResolvedValueOnce({ candidates: [{ remoteSessionId: "wrong", updatedAtMs: 1, details: { cwd: path + "2" } }], nextCursor: "next" })
        .mockResolvedValueOnce({ candidates: [{ remoteSessionId: "right", updatedAtMs: 1, details: { cwd: path } }] });
    vi.mocked(directPage).mockResolvedValue({ items: [{ id: "original", raw, createdAtMs: 1 }] });
    await open();
    expect(directPage).toHaveBeenCalledWith(expect.objectContaining({ remoteSessionId: "right" }));
    expect(box.textContent).toContain("Earlier question");
    await send();
    expect(resumeSession).toHaveBeenCalledWith(expect.objectContaining({ params: expect.objectContaining({ resume: "right" }) }));
    expect(JSON.parse(state.sessions.chat.metadata!).chatHistory.remoteSessionId).toBe("right");
});

it("edits and resets an icon beside the title without losing other metadata", async () => {
    await open();
    const edit = async () => {
        await act(async () => { button('[data-testid="session-title"]').dispatchEvent(new MouseEvent("dblclick", { bubbles: true })); });
        await click(`button[aria-label="${t("editIcon")}"]`);
    };
    await edit();
    await click("dialog .choice");
    expect(box.querySelector<HTMLInputElement>("dialog .choice-row input")!.value).toBe("💡");
    await type("dialog .choice-row input", "👩🏽‍🚀");
    await type('[data-testid="rename-input"]', "Space");
    await click('[data-testid="rename-save"]');
    expect(JSON.parse(state.sessions.chat.metadata!)).toMatchObject({ chatIcon: "👩🏽‍🚀", summary: { text: "Space" }, pinned: true });
    await edit();
    await click("dialog .choice-row .btn");
    await click('[data-testid="rename-save"]');
    expect(JSON.parse(state.sessions.chat.metadata!)).not.toHaveProperty("chatIcon");
});

it("reopens the saved import before synced turns without duplicating later provider output", async () => {
    const row = state.sessions.chat;
    row.metadata = JSON.stringify({
        ...JSON.parse(row.metadata!), chatHistoryBefore: 10,
        chatHistory: { machineId: "m", providerId: "claude", source: { kind: "claudeConfig" }, remoteSessionId: "original" },
    });
    const earlier = { role: "user", content: { type: "text", text: "Imported turn" } };
    vi.mocked(directPage).mockResolvedValue({ items: [
        { id: "original", raw: earlier, createdAtMs: 1 },
        { id: "duplicate", raw, createdAtMs: 15 },
    ] });
    await open();
    expect(directCandidates).not.toHaveBeenCalled();
    expect(box.textContent).toMatch(/Imported turn.*Earlier question/);
    expect(box.textContent?.match(/Earlier question/g)).toHaveLength(1);
});

it("keeps the picker and composer available if the provider cannot supply history", async () => {
    state.transcripts.chat.messages = [];
    vi.mocked(directCandidates).mockRejectedValueOnce(new Error("offline"));
    await open();
    expect(box.textContent).toContain(t("directLoadFailed"));
    expect(box.querySelector('[role="combobox"]')).toBeTruthy();
    await send();
    expect(resumeSession).toHaveBeenCalledOnce();
});
