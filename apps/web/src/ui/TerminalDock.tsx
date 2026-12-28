import "@xterm/xterm/css/xterm.css";

import { FitAddon } from "@xterm/addon-fit";
import { Terminal, type ITheme } from "@xterm/xterm";
import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";

import { RpcCallError } from "@/api/socket";
import { t } from "@/i18n";
import { attachFailure, attachUnsupported, clampDockHeight, clampSize, foldEvents, folderName, agentOnScreen, launchParams, nextPollDelay, POLL_MIN_MS, type TerminalEvent, type TerminalMode } from "@/sessions/terminalModel";
import { sessionRpc as rpc } from "@/store/store";
import { onThemeChange } from "@/theme";
import { IconClose, IconRetry, IconTerminal, IconTrash } from "./icons";

const HEIGHT_KEY = "halohive.terminalHeight";

type Status = { kind: "starting" } | { kind: "running" } | { kind: "exited"; code: number | null } | { kind: "error"; message: string };

/** Colors from the page's own CSS variables, so the terminal follows the light/dark theme. */
function themeFromCss(): ITheme {
    const css = getComputedStyle(document.documentElement);
    const v = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
    const bg = v("--bg", "#0f0f10");
    const fg = v("--text", "#ececef");
    return { background: bg, foreground: fg, cursor: fg, cursorAccent: bg, selectionBackground: v("--border-strong", "#3a3a41") };
}

/** fit() throws when the renderer is gone (after dispose, or before first paint). */
function safeFit(f: FitAddon | null) {
    try {
        f?.fit();
    } catch {
        /* not measurable yet */
    }
}

/** The daemon's error code when it refused a terminal call. */
const refusal = (e: unknown) => (e instanceof RpcCallError ? e.code : undefined);

function errText(e: unknown): string {
    if (refusal(e) === "terminal_disabled") return `${t("terminalOff")} hh terminal on`;
    return e instanceof Error && e.message && e.message !== "offline" ? e.message : t("sessionUnreachable");
}

/**
 * The agent's own TUI (`hh attach` on the machine), docked under the chat; a shell in the session's folder when there
 * is nothing to attach to. Hiding the dock detaches from the agent, which keeps running, as does the shell.
 */
export function TerminalDock({ sid, machineId, cwd, active, onClose }: { sid: string; machineId: string; cwd: string; active: boolean; onClose: () => void }) {
    const host = useRef<HTMLDivElement>(null);
    const term = useRef<Terminal | null>(null);
    const fit = useRef<FitAddon | null>(null);
    const session = useRef<{ id: string; cursor: number; gen: number } | null>(null);
    const gen = useRef(0);
    const inputQueue = useRef<string>("");
    const inputBusy = useRef(false);
    const [status, setStatus] = useState<Status>({ kind: "starting" });
    const [mode, setMode] = useState<TerminalMode>(active ? "attach" : "shell");
    /** Why the shell stands in for the agent. */
    const [reason, setReason] = useState<string | null>(null);
    /** The attach this view holds: its terminal id once the daemon answers. */
    const attach = useRef<Promise<string | null> | null>(null);
    const [height, setHeight] = useState(() => Number(localStorage.getItem(HEIGHT_KEY)) || 420);

    /** Closes this view's attach on the machine. That ends only the attached client, never the agent. */
    const detach = useCallback(() => {
        const held = attach.current;
        attach.current = null;
        if (!held) return;
        void held.then((id) => id && rpc(machineId, "daemon.terminal.close", { terminalId: id })).catch(() => undefined);
    }, [machineId]);

    // One read loop at a time. `kick` asks it to read again soon (after input) without starting a second loop.
    const loop = useRef<{ timer: number; busy: boolean; kicked: boolean; delay: number }>({ timer: 0, busy: false, kicked: false, delay: POLL_MIN_MS });

    const startRef = useRef<(mode: TerminalMode, restart?: boolean, reason?: string | null) => Promise<void>>(async () => undefined);
    /** What an attach printed until its TUI came up; null for a shell, or once the agent is on screen. */
    const preamble = useRef<string | null>(null);

    const schedule = useCallback(
        (delay: number) => {
            const l = loop.current;
            if (l.busy) {
                l.kicked = true;
                return;
            }
            window.clearTimeout(l.timer);
            l.timer = window.setTimeout(async () => {
                const s = session.current;
                if (!s || gen.current !== s.gen) return;
                l.busy = true;
                let got = false;
                try {
                    const r = await rpc<{ events: TerminalEvent[]; nextCursor: number }>(machineId, "daemon.terminal.stream.read", { terminalId: s.id, cursor: s.cursor });
                    if (gen.current !== s.gen) return;
                    s.cursor = r.nextCursor;
                    const batch = foldEvents(r.events ?? []);
                    if (batch.output) {
                        term.current?.write(batch.output);
                        got = true;
                        if (preamble.current !== null) preamble.current += batch.output;
                    }
                    if (preamble.current !== null && (batch.gap || agentOnScreen(preamble.current))) {
                        preamble.current = null;
                        setStatus({ kind: "running" });
                    }
                    if (batch.exited) {
                        // the attach ended before showing the agent: this session has nothing to attach to
                        if (preamble.current !== null) {
                            detach();
                            void startRef.current("shell", false, attachFailure(preamble.current) ?? "");
                            return;
                        }
                        // never drop from a live agent into a shell: keys meant for it would run there
                        if (attach.current) detach();
                        session.current = null;
                        setStatus({ kind: "exited", code: batch.exited.code });
                        return;
                    }
                } catch (e) {
                    if (gen.current !== s.gen) return;
                    // closed on the machine: another view of this session attached, or it sat idle too long
                    if (refusal(e) === "terminal_not_found") {
                        attach.current = null;
                        session.current = null;
                        setStatus({ kind: "exited", code: null });
                    } else setStatus({ kind: "error", message: errText(e) });
                    return;
                } finally {
                    l.busy = false;
                }
                l.delay = l.kicked ? POLL_MIN_MS : nextPollDelay(l.delay, got);
                l.kicked = false;
                schedule(l.delay);
            }, delay);
        },
        [machineId, detach],
    );

    const start = useCallback(
        async (next: TerminalMode, restart = false, why: string | null = null) => {
            const myGen = ++gen.current;
            session.current = null;
            inputQueue.current = "";
            preamble.current = next === "attach" ? "" : null;
            setMode(next);
            setReason(why);
            setStatus({ kind: "starting" });
            if (next === "shell") detach();
            const tm = term.current;
            if (!tm) return;
            safeFit(fit.current);
            const size = clampSize(tm.cols, tm.rows);
            try {
                // An attach always gets a fresh client. Joining one that is still open (page reloaded, second tab) would replay
                // its start here, and xterm's answers to the old terminal queries would be typed into the agent.
                const opened = rpc<{ terminalId: string }>(machineId, restart || next === "attach" ? "daemon.terminal.restart" : "daemon.terminal.ensure", { ...launchParams(next, sid, cwd), ...size }, 30_000);
                if (next === "attach") attach.current = opened.then((o) => o.terminalId, () => null);
                const r = await opened;
                if (gen.current !== myGen) return;
                tm.reset();
                // replay from the start of what the daemon kept, so a reused shell shows its recent output
                session.current = { id: r.terminalId, cursor: 0, gen: myGen };
                if (next === "shell") setStatus({ kind: "running" });
                void rpc(machineId, "daemon.terminal.resize", { terminalId: r.terminalId, ...size }).catch(() => undefined);
                window.clearTimeout(loop.current.timer);
                loop.current.kicked = false;
                loop.current.delay = POLL_MIN_MS;
                schedule(0);
                // after a failed attach the shell must be picked on purpose, not typed into by accident
                if (why === null) tm.focus();
                else tm.blur();
            } catch (e) {
                if (gen.current !== myGen) return;
                if (next === "attach" && attachUnsupported(refusal(e))) void startRef.current("shell", false, "");
                else setStatus({ kind: "error", message: errText(e) });
            }
        },
        [machineId, sid, cwd, schedule, detach],
    );
    startRef.current = start;

    const flushInput = useCallback(async () => {
        if (inputBusy.current) return;
        inputBusy.current = true;
        try {
            while (inputQueue.current && session.current) {
                const data = inputQueue.current;
                inputQueue.current = "";
                await rpc(machineId, "daemon.terminal.input", { terminalId: session.current.id, data }).catch(() => undefined);
                schedule(POLL_MIN_MS);
            }
        } finally {
            inputBusy.current = false;
        }
    }, [machineId, schedule]);

    // mount xterm once
    useEffect(() => {
        const el = host.current;
        if (!el) return;
        const mono = getComputedStyle(document.documentElement).getPropertyValue("--mono").trim();
        const tm = new Terminal({ fontFamily: mono || "monospace", fontSize: 13, lineHeight: 1.2, cursorBlink: true, scrollback: 5000, theme: themeFromCss(), allowProposedApi: false });
        const f = new FitAddon();
        tm.loadAddon(f);
        tm.open(el);
        term.current = tm;
        fit.current = f;
        const sub = tm.onData((d) => {
            if (!session.current) return;
            inputQueue.current += d;
            void flushInput();
        });

        let resizeTimer = 0;
        const ro = new ResizeObserver(() => {
            if (term.current !== tm) return;
            safeFit(f);
            window.clearTimeout(resizeTimer);
            resizeTimer = window.setTimeout(() => {
                const s = session.current;
                if (s) void rpc(machineId, "daemon.terminal.resize", { terminalId: s.id, ...clampSize(tm.cols, tm.rows) }).catch(() => undefined);
            }, 150);
        });
        ro.observe(el);

        const offTheme = onThemeChange(() => (tm.options.theme = themeFromCss()));

        // closing the page skips the cleanup below, and the daemon keeps a live attach for as long as it runs
        window.addEventListener("pagehide", detach);
        void start(active ? "attach" : "shell");
        return () => {
            window.removeEventListener("pagehide", detach);
            gen.current++;
            session.current = null;
            detach();
            window.clearTimeout(loop.current.timer);
            offTheme();
            ro.disconnect();
            window.clearTimeout(resizeTimer);
            sub.dispose();
            term.current = null;
            fit.current = null;
            // xterm still has a render frame queued; disposing in the same tick throws "reading dimensions"
            window.setTimeout(() => tm.dispose(), 0);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const kill = async () => {
        const s = session.current;
        gen.current++;
        session.current = null;
        if (s) await rpc(machineId, "daemon.terminal.close", { terminalId: s.id }).catch(() => undefined);
        setStatus({ kind: "exited", code: null });
    };

    const onDrag = (e: ReactPointerEvent<HTMLDivElement>) => {
        const startY = e.clientY;
        const startH = height;
        const avail = (e.currentTarget.closest(".session-col") as HTMLElement | null)?.clientHeight ?? window.innerHeight;
        const move = (ev: PointerEvent) => setHeight(clampDockHeight(startH + (startY - ev.clientY), avail));
        const up = () => {
            window.removeEventListener("pointermove", move);
            window.removeEventListener("pointerup", up);
            setHeight((h) => (localStorage.setItem(HEIGHT_KEY, String(h)), h));
        };
        window.addEventListener("pointermove", move);
        window.addEventListener("pointerup", up);
    };

    const restartLabel = mode === "attach" ? "liveCliReattach" : "terminalRestart";
    return (
        <section className="terminal-dock" style={{ height }} data-testid="terminal-dock">
            <div className="dock-grip" onPointerDown={onDrag} role="separator" aria-orientation="horizontal" aria-label={t("resize")} />
            <div className="dock-head">
                <span className="dock-badge" data-mode={mode} data-live={(mode === "attach" && status.kind === "running") || undefined} title={mode === "shell" ? cwd : undefined} data-testid="terminal-mode">
                    {mode === "attach" ? <span className="dot" /> : <IconTerminal size={13} />}
                    {mode === "attach" ? t("liveCli") : t("shellIn").replace("{dir}", folderName(cwd))}
                </span>
                {reason && status.kind === "running" && (
                    <span className="dock-note" title={reason} data-testid="terminal-reason">
                        {reason}
                    </span>
                )}
                {status.kind === "starting" && <span className="dock-note">{t("terminalStarting")}</span>}
                {status.kind === "exited" && <span className="dock-note">{mode === "attach" ? t("liveCliDetached") : status.code === null ? t("terminalClosed") : t("terminalExited").replace("{code}", String(status.code))}</span>}
                {status.kind === "error" && (
                    <span className="dock-note error" data-testid="terminal-error">
                        {status.message}
                    </span>
                )}
                <span className="spacer" />
                {(mode === "attach" || active) && (
                    <button className="btn btn-small" onClick={() => void start(mode === "attach" ? "shell" : "attach")} data-testid="terminal-switch">
                        {t(mode === "attach" ? "openShell" : "liveCli")}
                    </button>
                )}
                <button className="icon-btn icon-btn-small" onClick={() => void start(mode, status.kind !== "error")} aria-label={t(restartLabel)} title={t(restartLabel)} data-testid="terminal-restart">
                    <IconRetry size={15} />
                </button>
                {mode === "shell" && (
                    <button className="icon-btn icon-btn-small" onClick={() => void kill()} aria-label={t("terminalKill")} title={t("terminalKill")} data-testid="terminal-kill">
                        <IconTrash size={15} />
                    </button>
                )}
                <button className="icon-btn icon-btn-small" onClick={onClose} aria-label={t("terminalHide")} title={t("terminalHide")} data-testid="terminal-hide">
                    <IconClose size={15} />
                </button>
            </div>
            <div className="dock-term" ref={host} data-testid="terminal" />
        </section>
    );
}
