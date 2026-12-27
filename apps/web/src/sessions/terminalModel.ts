/** Session terminal: a shell on the session's machine, driven through the daemon.terminal.* machine RPCs. */

/** One terminal per session, shared with the old UI so both attach to the same shell. */
export const terminalKey = (sessionId: string) => `session:${sessionId}:terminal`;

export type TerminalEvent =
    | { t: "data"; data: string }
    | { t: "url"; url: string; kind: "auth" | "generic" }
    | { t: "gap"; droppedBefore: number }
    | { t: "exit"; exitCode: number | null; signal: number | null };

export type ReadBatch = { output: string; exited: { code: number | null; signal: number | null } | null; gap: boolean };

/** Folds a batch of stream events into what to write to the screen. */
export function foldEvents(events: readonly TerminalEvent[]): ReadBatch {
    let output = "";
    let exited: ReadBatch["exited"] = null;
    let gap = false;
    for (const e of events) {
        if (e.t === "data") output += e.data;
        else if (e.t === "gap") gap = true;
        else if (e.t === "exit") exited = { code: e.exitCode, signal: e.signal };
    }
    return { output, exited, gap };
}

export const POLL_MIN_MS = 60;
export const POLL_MAX_MS = 1000;

/** Next poll delay: fast right after output, backing off while the shell is quiet. */
export function nextPollDelay(prev: number, gotOutput: boolean): number {
    if (gotOutput) return POLL_MIN_MS;
    return Math.min(POLL_MAX_MS, Math.max(POLL_MIN_MS, Math.round(prev * 1.6)));
}

/** Clamps a fitted size to what the daemon accepts (2..500). */
export function clampSize(cols: number, rows: number): { cols: number; rows: number } {
    const c = (n: number) => Math.min(500, Math.max(2, Math.floor(Number.isFinite(n) ? n : 2)));
    return { cols: c(cols), rows: c(rows) };
}

export const DOCK_MIN = 120;

/** Dock height after a drag, kept between DOCK_MIN and 80% of the available height. */
export function clampDockHeight(h: number, available: number): number {
    return Math.round(Math.min(Math.max(DOCK_MIN, available * 0.8), Math.max(DOCK_MIN, h)));
}
