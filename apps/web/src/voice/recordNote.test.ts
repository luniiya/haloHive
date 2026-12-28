import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { recordNote } from "./recordNote";
import { MAX_ATTACHMENT_BYTES } from "@/sessions/attachmentsModel";

const stop = vi.fn();
const close = vi.fn();
let track: EventTarget & { muted: boolean; readyState: string };
const resume = vi.fn();
let state: string;
const mic = { getTracks: () => [{ stop }], getAudioTracks: () => [track] };
const getUserMedia = vi.fn();
const node = { connect: vi.fn(), disconnect: vi.fn(), onaudioprocess: (_: unknown) => {} };

beforeEach(() => {
    vi.resetAllMocks();
    track = Object.assign(new EventTarget(), { muted: false, readyState: "live" });
    state = "running";
    close.mockResolvedValue(undefined);
    getUserMedia.mockResolvedValue(mic);
    vi.stubGlobal("navigator", { mediaDevices: { getUserMedia } });
    vi.stubGlobal("AudioContext", class {
        sampleRate = 48000;
        resume = resume;
        state = state;
        createMediaStreamSource = () => ({ connect: vi.fn(), disconnect: vi.fn() });
        createScriptProcessor = () => node;
        close = close;
    });
});
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

it("releases the mic even if permission arrives after cancellation", async () => {
    let allow!: (value: typeof mic) => void;
    const permission = new Promise<typeof mic>(resolve => { allow = resolve; });
    getUserMedia.mockReturnValue(permission);
    const failed = vi.fn();
    const recorder = recordNote(vi.fn(), failed);
    await Promise.resolve();
    expect(getUserMedia).toHaveBeenCalledOnce();
    recorder.close();
    allow(mic);
    await permission;
    expect(stop).toHaveBeenCalledOnce();
    expect(close).toHaveBeenCalledOnce();
    expect(failed).not.toHaveBeenCalled();
});

it("stops capture at five minutes and retains the WAV for explicit send", async () => {
    const progress = vi.fn();
    const recorder = recordNote(progress, vi.fn());
    await Promise.resolve();
    await Promise.resolve();
    const inputBuffer = { getChannelData: () => new Float32Array(48000) };
    for (let i = 0; i <= 300; i++) node.onaudioprocess({ inputBuffer });
    expect(progress).toHaveBeenLastCalledWith(300);
    expect(stop).toHaveBeenCalledOnce();
    const size = recorder.finish()?.size;
    expect(size).toBe(9_600_044);
    expect(size).toBeLessThan(MAX_ATTACHMENT_BYTES);
    expect(close).toHaveBeenCalledOnce();
});

it("resumes synchronously and rejects a still suspended context", async () => {
    state = "suspended";
    const failed = vi.fn();
    recordNote(vi.fn(), failed);
    expect(resume).toHaveBeenCalledOnce();
    await Promise.resolve();
    expect(failed).toHaveBeenCalledOnce();
    expect(getUserMedia).not.toHaveBeenCalled();
});

it("retries rejected audio constraints and meters the resulting PCM", async () => {
    getUserMedia.mockRejectedValueOnce(new DOMException("", "OverconstrainedError"));
    const level = vi.fn();
    const recorder = recordNote(vi.fn(), vi.fn(), level);
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    expect(getUserMedia.mock.calls).toEqual([
        [{ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } }],
        [{ audio: true }],
    ]);
    const samples = new Float32Array(1920);
    const inputBuffer = { getChannelData: () => samples };
    node.onaudioprocess({ inputBuffer });
    expect(level).toHaveBeenLastCalledWith(0);
    expect(recorder.silent).toBe(true);
    samples.fill(0.1, 960);
    node.onaudioprocess({ inputBuffer });
    expect(level.mock.lastCall![0]).toBeGreaterThan(0);
    expect(level.mock.lastCall![0]).toBeLessThanOrEqual(1);
    expect(recorder.silent).toBe(false);
    recorder.close();
});

it("does not retry a permission denial", async () => {
    getUserMedia.mockRejectedValueOnce(new DOMException("", "NotAllowedError"));
    const failed = vi.fn();
    recordNote(vi.fn(), failed);
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    expect(getUserMedia).toHaveBeenCalledOnce();
    expect(failed).toHaveBeenCalledOnce();
});

it.each(["mute", "ended"])("reports a track %s once and releases the mic", async event => {
    const failed = vi.fn();
    recordNote(vi.fn(), failed);
    await Promise.resolve();
    await Promise.resolve();
    track.dispatchEvent(new Event(event));
    track.dispatchEvent(new Event("ended"));
    expect(failed).toHaveBeenCalledOnce();
    expect(stop).toHaveBeenCalledOnce();
});

it("detects stalled processing after permission", async () => {
    vi.useFakeTimers();
    const failed = vi.fn();
    recordNote(vi.fn(), failed);
    await vi.advanceTimersByTimeAsync(3001);
    expect(failed).toHaveBeenCalledOnce();
    expect(stop).toHaveBeenCalledOnce();
});
