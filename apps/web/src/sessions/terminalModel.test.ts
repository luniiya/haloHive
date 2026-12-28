import { expect, it } from "vitest";

import { attachFailure, attachUnsupported, clampDockHeight, clampSize, foldEvents, folderName, agentOnScreen, launchParams, nextPollDelay, POLL_MAX_MS, POLL_MIN_MS, terminalKey } from "./terminalModel";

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

it("launchParams attaches by session id and never names a key or command", () => {
    expect(launchParams("attach", "abc", "/w")).toEqual({ launch: { kind: "session_attach", sessionId: "abc" }, cwd: "/w" });
    expect(launchParams("shell", "abc", "/w")).toEqual({ terminalKey: "session:abc:terminal", cwd: "/w" });
});

it("attachUnsupported leaves other refusals alone", () => {
    expect(attachUnsupported("terminal_invalid_request")).toBe(true);
    expect(attachUnsupported("terminal_disabled")).toBe(false);
});

it("agentOnScreen tells a TUI from an error message", () => {
    expect(agentOnScreen("\x1b[?1049h\x1b[H")).toBe(true);
    expect(agentOnScreen("\x1b[?2004h")).toBe(true);
    expect(agentOnScreen("\x1b[31m✗\x1b[39m Not attachable\r\n\x1b[?25h")).toBe(false);
});

it("attachFailure keeps the reason hh printed", () => {
    expect(attachFailure("\x1b[31m✗\x1b[39m This session was started outside tmux.\r\n\x1b[90mStart a new one.\x1b[39m\r\n")).toBe("This session was started outside tmux.");
    expect(attachFailure("\r\n")).toBeNull();
});

it("folderName", () => {
    expect(folderName("/home/user/app/")).toBe("app");
    expect(folderName("C:\\work\\app")).toBe("app");
    expect(folderName("/")).toBe("/");
    expect(folderName("")).toBe("~");
});
