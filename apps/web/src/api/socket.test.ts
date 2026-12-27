import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { waitConnected } from "./socket";

function fakeSocket(connected = false) {
    const listeners = new Set<() => void>();
    return {
        connected,
        once: (_: "connect", fn: () => void) => listeners.add(fn),
        off: (_: "connect", fn: () => void) => listeners.delete(fn),
        connect() {
            this.connected = true;
            listeners.forEach((fn) => fn());
            listeners.clear();
        },
        listeners,
    };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

it("resolves at once when already connected", async () => {
    await expect(waitConnected(fakeSocket(true), 1000)).resolves.toBe(true);
});

it("waits for the connect event", async () => {
    const s = fakeSocket();
    const p = waitConnected(s, 1000);
    vi.advanceTimersByTime(300);
    s.connect();
    await expect(p).resolves.toBe(true);
});

it("gives up after the wait and drops its listener", async () => {
    const s = fakeSocket();
    const p = waitConnected(s, 1000);
    vi.advanceTimersByTime(1000);
    await expect(p).resolves.toBe(false);
    expect(s.listeners.size).toBe(0);
});
