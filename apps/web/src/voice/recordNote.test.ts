import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { recordNote } from "./recordNote";
import { MAX_ATTACHMENT_BYTES } from "@/sessions/attachmentsModel";

const stop = vi.fn();
const close = vi.fn();
const mic = { getTracks: () => [{ stop }], getAudioTracks: () => [] };
const getUserMedia = vi.fn();
const node = { connect: vi.fn(), disconnect: vi.fn(), onaudioprocess: (_: unknown) => {} };

beforeEach(() => {
    vi.resetAllMocks();
    close.mockResolvedValue(undefined);
    getUserMedia.mockResolvedValue(mic);
    vi.stubGlobal("navigator", { mediaDevices: { getUserMedia } });
    vi.stubGlobal("AudioContext", class {
        sampleRate = 48000;
        resume = async () => {};
        createMediaStreamSource = () => ({ connect: vi.fn() });
        createScriptProcessor = () => node;
        close = close;
    });
});
afterEach(() => vi.unstubAllGlobals());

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
