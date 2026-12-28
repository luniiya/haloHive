// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { Composer } from "./Composer";
import { FileChips } from "./FileChips";
import { SessionMediaLoader, sessionMediaLoader } from "./mediaLoader";

const mocks = vi.hoisted(() => ({ start: vi.fn(), close: vi.fn(), send: vi.fn() }));
vi.mock("@/voice/recordNote", () => ({ recordNote: mocks.start }));
vi.mock("@/store/accountSettings", () => ({ useAccountSettings: () => ({ settings: {} }) }));

let el: HTMLDivElement;
let root: Root;
const file = new File(["pcm"], "voice-note-1.wav", { type: "audio/wav" });
beforeEach(() => {
    vi.resetAllMocks();
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    el = document.createElement("div");
    document.body.append(el);
    root = createRoot(el);
    mocks.start.mockReturnValue({ close: mocks.close, finish: () => file });
});
afterEach(() => {
    act(() => root.unmount());
    el.remove();
    sessionStorage.clear();
    vi.unstubAllGlobals();
    vi.useRealTimers();
});

function click(selector: string) {
    act(() => el.querySelector<HTMLButtonElement>(selector)!.click());
}

function record() {
    act(() => root.render(<Composer sessionId="s" onSend={mocks.send} />));
    click(".note-mic");
    expect(el.querySelector("button[type=submit]")?.hasAttribute("disabled")).toBe(true);
    act(() => mocks.start.mock.calls[0]![0](4));
    expect(el.querySelector('[role="timer"]')?.textContent).toBe("0:04");
}

it.each(["", "a caption"])("sends a single normal attachment with draft %s", draft => {
    sessionStorage.setItem("halohive.draft.s", draft);
    record();
    click("button[type=submit]");
    expect(mocks.send).toHaveBeenCalledExactlyOnceWith(draft || "Voice message", [file]);
    expect(el.querySelector(".note-mic")).toBeTruthy();
});

it("discards recording without losing the draft", () => {
    sessionStorage.setItem("halohive.draft.s", "draft");
    record();
    click(".note-bar .icon-btn");
    expect(mocks.close).toHaveBeenCalledOnce();
    expect(mocks.send).not.toHaveBeenCalled();
    expect(el.querySelector("textarea")?.value).toBe("draft");
});

it("returns to the mic on access failure", () => {
    act(() => root.render(<Composer sessionId="s" onSend={mocks.send} />));
    click(".note-mic");
    act(() => mocks.start.mock.calls[0]![1]());
    expect(el.querySelector('[role="alert"]')).toBeTruthy();
    expect(el.querySelector(".note-mic")).toBeTruthy();
});

it("plays an uploaded note through the session file reader", async () => {
    const audio = { name: file.name, path: ".halohive/uploads/x/note.wav", mimeType: file.type };
    const read = vi.fn().mockResolvedValue("QUJD");
    await act(async () => root.render(
        <SessionMediaLoader.Provider value={sessionMediaLoader(read)}>
            <FileChips files={[{ name: file.name, sizeBytes: 3, audio }]} />
        </SessionMediaLoader.Provider>
    ));
    expect(read).toHaveBeenCalledWith(audio.path);
    expect(el.querySelector<HTMLAudioElement>("audio[controls]")?.src).toBe("data:audio/wav;base64,QUJD");
});

function shortcut(draft = "") {
    vi.useFakeTimers();
    sessionStorage.setItem("halohive.draft.s", draft);
    act(() => root.render(<Composer sessionId="s" onSend={mocks.send} />));
    return el.querySelector("textarea")!;
}

function space(target: EventTarget, type = "keydown", options: KeyboardEventInit = {}) {
    const event = new KeyboardEvent(type, { code: "Space", key: " ", bubbles: true, cancelable: true, ...options });
    act(() => { target.dispatchEvent(event); });
    return event.defaultPrevented;
}

it("records once on a long Space press and leaves the WAV ready to send", () => {
    const input = shortcut();
    expect(space(input)).toBe(false);
    act(() => vi.advanceTimersByTime(299));
    expect(mocks.start).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(space(input, "keydown", { repeat: true })).toBe(true);
    expect(mocks.start).toHaveBeenCalledOnce();
    space(window, "keyup");
    act(() => vi.advanceTimersByTime(80));
    expect(el.querySelector(".file-chip-name")?.textContent).toBe(file.name);
    expect(mocks.send).not.toHaveBeenCalled();
    click("button[type=submit]");
    expect(mocks.send).toHaveBeenCalledExactlyOnceWith("Voice message", [file]);
});

it("leaves typing, modified Space and native controls alone", () => {
    const input = shortcut("a caption");
    expect(space(input)).toBe(false);
    expect(space(el.querySelector(".note-mic")!)).toBe(false);
    expect(space(document.body, "keydown", { ctrlKey: true })).toBe(false);
    act(() => vi.advanceTimersByTime(400));
    expect(mocks.start).not.toHaveBeenCalled();
});

it("cancels a short press and releases a pending mic request on focus loss", () => {
    const input = shortcut();
    space(input);
    space(input, "keyup");
    act(() => vi.advanceTimersByTime(400));
    expect(mocks.start).not.toHaveBeenCalled();
    const finish = vi.fn(() => null);
    mocks.start.mockReturnValue({ finish, close: mocks.close });
    space(document.body);
    act(() => vi.advanceTimersByTime(400));
    act(() => { window.dispatchEvent(new Event("blur")); });
    space(window, "keyup");
    act(() => vi.advanceTimersByTime(80));
    expect(finish).toHaveBeenCalledOnce();
    expect(el.querySelector(".note-mic")).toBeTruthy();
    expect(el.querySelector(".file-chip")).toBeNull();
    expect(mocks.send).not.toHaveBeenCalled();
});

it.each([2, 5, 30])("keeps recording through %i seconds of Space repeats and focus changes", seconds => {
    const input = shortcut();
    const finish = vi.fn(() => file);
    mocks.start.mockReturnValue({ finish, close: mocks.close });
    act(() => input.focus());
    space(input);
    for (let frame = 1; frame <= seconds * 30; frame++) {
        act(() => vi.advanceTimersByTime(Math.round(frame * 1000 / 30) - Math.round((frame - 1) * 1000 / 30)));
        if (frame === 12) {
            act(() => mocks.start.mock.calls[0]![0](0));
            act(() => el.querySelector<HTMLButtonElement>(".note-bar .send")!.focus());
        }
        expect(finish).not.toHaveBeenCalled();
        expect(space(document.activeElement!, "keydown", { repeat: true })).toBe(true);
    }
    expect(mocks.start).toHaveBeenCalledOnce();
    expect(mocks.close).not.toHaveBeenCalled();
    expect(space(document.activeElement!, "keyup")).toBe(true);
    space(window, "keyup");
    act(() => vi.advanceTimersByTime(80));
    expect(finish).toHaveBeenCalledOnce();
    expect(mocks.send).not.toHaveBeenCalled();
    click("button[type=submit]");
    expect(mocks.send).toHaveBeenCalledExactlyOnceWith("Voice message", [file]);
});

it("stages once on window blur and suppresses trailing repeats until release", () => {
    shortcut();
    const finish = vi.fn(() => file);
    mocks.start.mockReturnValue({ finish, close: mocks.close });
    space(document.body);
    act(() => vi.advanceTimersByTime(2500));
    act(() => { window.dispatchEvent(new Event("blur")); });
    expect(finish).toHaveBeenCalledOnce();
    expect(space(el.querySelector(".note-mic")!, "keydown", { repeat: true })).toBe(true);
    expect(space(window, "keyup")).toBe(true);
    expect(finish).toHaveBeenCalledOnce();
    expect(el.querySelectorAll(".file-chip-name")).toHaveLength(1);
    expect(mocks.send).not.toHaveBeenCalled();
});

it("keeps one recording through three seconds of X11 Space keyup/keydown pairs", () => {
    const input = shortcut();
    const finish = vi.fn(() => file);
    mocks.start.mockReturnValue({ finish, close: mocks.close });
    space(input);
    for (let ms = 33; ms + 5 <= 3000; ms += 33) {
        act(() => vi.advanceTimersByTime(ms === 33 ? 33 : 28));
        expect(space(input, "keyup")).toBe(true);
        act(() => vi.advanceTimersByTime(5));
        expect(space(input, "keydown", { repeat: ms % 2 === 0 })).toBe(true);
        expect(mocks.start).toHaveBeenCalledTimes(ms + 5 < 300 ? 0 : 1);
        expect(finish).not.toHaveBeenCalled();
        expect(mocks.close).not.toHaveBeenCalled();
    }
    act(() => vi.advanceTimersByTime(25));
    expect(space(input, "keyup")).toBe(true);
    act(() => vi.advanceTimersByTime(79));
    expect(finish).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(finish).toHaveBeenCalledOnce();
    expect(el.querySelectorAll(".file-chip-name")).toHaveLength(1);
});

it("does not start the mic when a short press ends just before the threshold", () => {
    const input = shortcut();
    space(input);
    act(() => vi.advanceTimersByTime(299));
    space(input, "keyup");
    act(() => vi.advanceTimersByTime(100));
    expect(mocks.start).not.toHaveBeenCalled();
});

it("survives the first repeat at 540 ms and clears a pending release on hide", () => {
    const input = shortcut();
    const finish = vi.fn(() => file);
    mocks.start.mockReturnValue({ finish, close: mocks.close });
    space(input);
    act(() => vi.advanceTimersByTime(540));
    space(input, "keyup");
    act(() => vi.advanceTimersByTime(2));
    space(input);
    act(() => vi.advanceTimersByTime(100));
    expect(finish).not.toHaveBeenCalled();
    space(input, "keyup");
    const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
    act(() => { document.dispatchEvent(new Event("visibilitychange")); });
    hidden.mockRestore();
    expect(finish).toHaveBeenCalledOnce();
    space(document.body);
    act(() => vi.advanceTimersByTime(300));
    expect(mocks.start).toHaveBeenCalledTimes(2);
});

it("lights the meter and holds a silent note for local review or removal", () => {
    const revoke = vi.fn();
    vi.stubGlobal("URL", { createObjectURL: () => "blob:preview", revokeObjectURL: revoke });
    mocks.start.mockReturnValue({ close: mocks.close, finish: () => file, silent: true });
    record();
    act(() => mocks.start.mock.calls[0]![2](0.5));
    expect(el.querySelectorAll('.note-meter [data-lit="true"]')).toHaveLength(4);
    click(".note-bar .send");
    expect(mocks.send).not.toHaveBeenCalled();
    expect(el.querySelector('[role="alert"]')?.textContent).toBe("No voice detected — check your mic");
    expect(el.querySelector("audio")?.src).toBe("blob:preview");
    click(".file-chip-remove");
    expect(el.querySelector('[role="alert"]')).toBeNull();
    expect(revoke).toHaveBeenCalledWith("blob:preview");
});
