import "@xterm/xterm/css/xterm.css";

import { FitAddon } from "@xterm/addon-fit";
import { Terminal, type ITheme } from "@xterm/xterm";
import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";

import { t } from "@/i18n";
import { clampDockHeight, clampSize, foldEvents, nextPollDelay, POLL_MIN_MS, terminalKey, type TerminalEvent } from "@/sessions/terminalModel";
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

const errText = (e: unknown) => (e instanceof Error && e.message && e.message !== "offline" ? e.message : t("sessionUnreachable"));

/** A shell in the session's folder, docked under the chat. The shell keeps running when the dock is hidden. */
export function TerminalDock({ sid, machineId, cwd, onClose }: { sid: string; machineId: string; cwd: string; onClose: () => void }) {
    const host = useRef<HTMLDivElement>(null);
    const term = useRef<Terminal | null>(null);
    const fit = useRef<FitAddon | null>(null);
    const session = useRef<{ id: string; cursor: number; gen: number } | null>(null);
    const gen = useRef(0);
    const inputQueue = useRef<string>("");
    const inputBusy = useRef(false);
    const [status, setStatus] = useState<Status>({ kind: "starting" });
    const [height, setHeight] = useState(() => Number(localStorage.getItem(HEIGHT_KEY)) || 280);

    // One read loop at a time. `kick` asks it to read again soon (after input) without starting a second loop.
    const loop = useRef<{ timer: number; busy: boolean; kicked: boolean; delay: number }>({ timer: 0, busy: false, kicked: false, delay: POLL_MIN_MS });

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
                    }
                    if (batch.exited) {
                        setStatus({ kind: "exited", code: batch.exited.code });
                        return;
                    }
                } catch (e) {
                    if (gen.current === s.gen) setStatus({ kind: "error", message: errText(e) });
                    return;
                } finally {
                    l.busy = false;
                }
                l.delay = l.kicked ? POLL_MIN_MS : nextPollDelay(l.delay, got);
                l.kicked = false;
                schedule(l.delay);
            }, delay);
        },
        [machineId],
    );

    const start = useCallback(
        async (restart: boolean) => {
            const myGen = ++gen.current;
            session.current = null;
            setStatus({ kind: "starting" });
            const tm = term.current;
            if (!tm) return;
            safeFit(fit.current);
            const size = clampSize(tm.cols, tm.rows);
            try {
                const r = await rpc<{ terminalId: string }>(machineId, restart ? "daemon.terminal.restart" : "daemon.terminal.ensure", { terminalKey: terminalKey(sid), cwd, ...size }, 30_000);
                if (gen.current !== myGen) return;
                tm.reset();
                // replay from the start of what the daemon kept, so a reused shell shows its recent output
                session.current = { id: r.terminalId, cursor: 0, gen: myGen };
                setStatus({ kind: "running" });
                void rpc(machineId, "daemon.terminal.resize", { terminalId: r.terminalId, ...size }).catch(() => undefined);
                window.clearTimeout(loop.current.timer);
                loop.current.kicked = false;
                loop.current.delay = POLL_MIN_MS;
                schedule(0);
                tm.focus();
            } catch (e) {
                if (gen.current === myGen) setStatus({ kind: "error", message: errText(e) });
            }
        },
        [machineId, sid, cwd, schedule],
    );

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

        void start(false);
        return () => {
            gen.current++;
            session.current = null;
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

    return (
        <section className="terminal-dock" style={{ height }} data-testid="terminal-dock">
            <div className="dock-grip" onPointerDown={onDrag} role="separator" aria-orientation="horizontal" aria-label={t("resize")} />
            <div className="dock-head">
                <IconTerminal size={15} />
                <span className="dock-title">{t("terminal")}</span>
                {status.kind === "starting" && <span className="dock-note">{t("terminalStarting")}</span>}
                {status.kind === "exited" && <span className="dock-note">{status.code === null ? t("terminalClosed") : t("terminalExited").replace("{code}", String(status.code))}</span>}
                {status.kind === "error" && (
                    <span className="dock-note error" data-testid="terminal-error">
                        {status.message}
                    </span>
                )}
                <span className="spacer" />
                <button className="icon-btn icon-btn-small" onClick={() => void start(status.kind !== "error")} aria-label={t("terminalRestart")} title={t("terminalRestart")} data-testid="terminal-restart">
                    <IconRetry size={15} />
                </button>
                <button className="icon-btn icon-btn-small" onClick={() => void kill()} aria-label={t("terminalKill")} title={t("terminalKill")} data-testid="terminal-kill">
                    <IconTrash size={15} />
                </button>
                <button className="icon-btn icon-btn-small" onClick={onClose} aria-label={t("terminalHide")} title={t("terminalHide")} data-testid="terminal-hide">
                    <IconClose size={15} />
                </button>
            </div>
            <div className="dock-term" ref={host} data-testid="terminal" />
        </section>
    );
}
