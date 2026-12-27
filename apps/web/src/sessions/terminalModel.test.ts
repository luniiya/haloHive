import { expect, it } from "vitest";

import { clampDockHeight, clampSize, foldEvents, nextPollDelay, POLL_MAX_MS, POLL_MIN_MS, terminalKey } from "./terminalModel";

it("terminalKey matches the old UI's key", () => {
    expect(terminalKey("abc")).toBe("session:abc:terminal");
});

it("foldEvents joins data and notes gaps and exit", () => {
    expect(foldEvents([])).toEqual({ output: "", exited: null, gap: false });
    expect(
        foldEvents([
            { t: "data", data: "a" },
            { t: "gap", droppedBefore: 3 },
            { t: "url", url: "https://x.y", kind: "generic" },
            { t: "data", data: "b" },
            { t: "exit", exitCode: 0, signal: null },
        ]),
    ).toEqual({ output: "ab", exited: { code: 0, signal: null }, gap: true });
});

it("nextPollDelay resets on output and backs off to the cap", () => {
    expect(nextPollDelay(800, true)).toBe(POLL_MIN_MS);
    expect(nextPollDelay(POLL_MIN_MS, false)).toBe(96);
    let d = POLL_MIN_MS;
    for (let i = 0; i < 20; i++) d = nextPollDelay(d, false);
    expect(d).toBe(POLL_MAX_MS);
});

it("clampSize keeps sizes in 2..500", () => {
    expect(clampSize(80.7, 24.2)).toEqual({ cols: 80, rows: 24 });
    expect(clampSize(1, 900)).toEqual({ cols: 2, rows: 500 });
    expect(clampSize(NaN, 10)).toEqual({ cols: 2, rows: 10 });
});

it("clampDockHeight", () => {
    expect(clampDockHeight(50, 800)).toBe(120);
    expect(clampDockHeight(300, 800)).toBe(300);
    expect(clampDockHeight(900, 800)).toBe(640);
});
