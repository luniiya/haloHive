// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { LiveCamera } from "./LiveCamera";
import { FileChips } from "./FileChips";
import { SessionMediaLoader } from "./mediaLoader";

let root: Root;
let el: HTMLDivElement;
const send = vi.fn();
const close = vi.fn();
const track = { stop: vi.fn() };
const stream = { active: true, getTracks: () => [track], getVideoTracks: () => [track] };
const getUserMedia = vi.fn();
const encode = vi.fn();

beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers();
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    vi.stubGlobal("navigator", { mediaDevices: { getUserMedia } });
    getUserMedia.mockResolvedValue(stream);
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ drawImage: vi.fn() } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation(encode);
    encode.mockImplementation(cb => cb(new Blob(["jpeg"], { type: "image/jpeg" })));
    el = document.createElement("div");
    root = createRoot(el);
});
afterEach(() => {
    act(() => root.unmount());
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.useRealTimers();
});

async function open() {
    await act(async () => root.render(<LiveCamera onSend={send} onClose={close} />));
    const video = el.querySelector("video")!;
    Object.defineProperties(video, { videoWidth: { value: 1920 }, videoHeight: { value: 1080 } });
    if (video.srcObject) act(() => { video.dispatchEvent(new Event("playing")); });
}
const click = async (selector: string) => {
    await act(async () => el.querySelector<HTMLButtonElement>(selector)!.click());
};
const tick = async () => { await act(async () => { await vi.advanceTimersByTimeAsync(5000); }); };

it("requests only the camera until recording, flips and releases tracks", async () => {
    await open();
    expect(getUserMedia).toHaveBeenCalledWith({ video: { facingMode: "environment" } });
    await click('[aria-label="Flip camera"]');
    expect(track.stop).toHaveBeenCalledOnce();
    expect(getUserMedia).toHaveBeenLastCalledWith({ video: { facingMode: "user" } });
    act(() => root.render(null));
    expect(track.stop).toHaveBeenCalledTimes(2);
});

it("keeps close available when camera access fails", async () => {
    getUserMedia.mockRejectedValueOnce(new Error());
    await open();
    expect(el.querySelector('[role=alert]')).toBeTruthy();
    await click('[aria-label="Close"]');
    expect(close).toHaveBeenCalledOnce();
});

it("only sends on opt-in, skips busy ticks and pauses after a send failure", async () => {
    await open();
    await tick();
    expect(send).not.toHaveBeenCalled();
    let finish!: (ok: boolean) => void;
    send.mockReturnValueOnce(new Promise<boolean>(resolve => { finish = resolve; }));
    await click("[aria-pressed=false]");
    expect(el.textContent).toContain("LIVE");
    await tick();
    await tick();
    expect(send).toHaveBeenCalledOnce();
    expect(send).toHaveBeenCalledWith("", [expect.objectContaining({ type: "image/jpeg" })]);
    expect(encode).toHaveBeenCalledWith(expect.any(Function), "image/jpeg", 0.78);
    await act(async () => finish(false));
    await tick();
    expect(send).toHaveBeenCalledOnce();
    expect(el.textContent).not.toContain("LIVE");
});

it("discards a frame still encoding at pause and allows a manual snap", async () => {
    await open();
    encode.mockImplementationOnce(() => {});
    await click("[aria-pressed=false]");
    await tick();
    await click("[aria-pressed=true]");
    await act(async () => encode.mock.calls[0]![0](new Blob(["jpeg"])));
    await tick();
    expect(send).not.toHaveBeenCalled();
    await click(".camera-actions button");
    expect(send).toHaveBeenCalledOnce();
});

it("loads video only on demand and provides inline playback controls", async () => {
    const load = vi.fn().mockResolvedValue("data:video/mp4;base64,AAAA");
    const video = { name: "clip.mp4", path: ".halohive/uploads/id/clip.mp4", mimeType: "video/mp4" };
    act(() => root.render(<SessionMediaLoader.Provider value={load}>
        <FileChips files={[{ name: video.name, sizeBytes: 3, video }]} />
    </SessionMediaLoader.Provider>));
    expect(load).not.toHaveBeenCalled();
    await click("button");
    expect(load).toHaveBeenCalledWith(video);
    expect(el.querySelector("video")).toMatchObject({ muted: true, controls: true, playsInline: true });
});

it("records with audio, sends the captioned clip on stop, and discards a recording on close", async () => {
    const mic = { stop: vi.fn() };
    getUserMedia.mockResolvedValueOnce(stream).mockResolvedValue({ getAudioTracks: () => [mic], getTracks: () => [mic] });
    vi.stubGlobal("MediaStream", class {
        constructor(public tracks: unknown[]) {}
        getAudioTracks() { return [mic]; }
    });
    vi.stubGlobal("MediaRecorder", class {
        static isTypeSupported(type: string) { return type === "video/mp4"; }
        state = "inactive";
        ondataavailable!: (event: { data: Blob }) => void;
        onstop!: () => void;
        constructor(public stream: { tracks: unknown[] }) {}
        start() {
            expect(this.stream.tracks).toEqual([track, mic]);
            this.state = "recording";
        }
        stop() {
            this.state = "inactive";
            this.ondataavailable({ data: new Blob(["clip"]) });
            this.onstop();
        }
    });
    await open();
    const input = el.querySelector("input")!;
    act(() => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, " Describe ");
        input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    const button = ".camera-actions button:nth-child(2)";
    await click(button);
    expect(getUserMedia).toHaveBeenLastCalledWith({ audio: true });
    await tick();
    expect(el.querySelector("[role=timer]")?.textContent).toBe("0:05");
    await click(button);
    expect(send).toHaveBeenCalledWith("Describe", [expect.objectContaining({ type: "video/mp4" })]);
    expect(mic.stop).toHaveBeenCalledOnce();
    await click(button);
    act(() => root.render(null));
    expect(send).toHaveBeenCalledOnce();
    expect(track.stop).toHaveBeenCalled();
});
