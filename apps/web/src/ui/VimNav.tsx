import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router";
import { t, type MessageKey } from "@/i18n";
import { setSidebarTab } from "@/store/store";
import { Dialog } from "./Dialog";
import { chords, command, hintLabels, routes } from "./vimKeys";
import "./vim.css";

const shortcuts: [string, MessageKey][] = [
    ["j k · gg G", "vimMove"], ["f", "vimHints"], ["/", "searchSessions"], ["i", "messagePlaceholder"],
    ["gs · :sessions", "sessionsTab"], ["gc · :chat", "chatsTab"], ["gp", "projects"],
    ["gh · :hive", "officeTitle"], ["gn", "inbox"], ["g, · :settings", "settings"],
    [":new", "newSession"], [":newchat", "newChat"], [":stats", "statsTitle"],
    ["? · :help", "vimMode"], ["Esc · :q", "close"],
];

function move(key: string) {
    const scroller = document.querySelector<HTMLElement>(".main .scroller");
    const focus = document.activeElement;
    if (scroller && !focus?.closest(".sidebar")) {
        if (key === "top") scroller.scrollTop = 0;
        else if (key === "G") scroller.scrollTop = scroller.scrollHeight;
        else scroller.scrollTop += key === "j" ? 80 : -80;
        return;
    }
    const rows = [...document.querySelectorAll<HTMLElement>(".sidebar .session-item, .sidebar .rail-item")];
    const index = rows.findIndex(row => row === focus);
    const last = rows.length - 1;
    let target = index;
    if (key === "top") target = 0;
    else if (key === "G") target = last;
    else if (key === "j") target = Math.min(last, index + 1);
    else target = index < 0 ? last : Math.max(0, index - 1);
    rows[target]?.focus();
    rows[target]?.scrollIntoView?.({ block: "nearest" });
}

function collectHints(scope: ParentNode) {
    const targets = [...scope.querySelectorAll<HTMLElement>('a[href], button, [role="button"]')]
        .filter(el => !el.matches(':disabled, [aria-disabled="true"]') && !el.closest('[inert], [aria-hidden="true"]'))
        .flatMap(el => {
            const r = el.getBoundingClientRect();
            const x = Math.max(0, r.left), y = Math.max(0, r.top);
            if (getComputedStyle(el).opacity === "0") return [];
            if (r.right <= x || r.bottom <= y || x >= innerWidth || y >= innerHeight) return [];
            const hit = document.elementFromPoint((x + Math.min(innerWidth, r.right)) / 2, (y + Math.min(innerHeight, r.bottom)) / 2);
            if (!el.contains(hit)) return [];
            return [{ el, x: Math.min(x + 2, innerWidth - 36), y: Math.min(y + 2, innerHeight - 22) }];
        });
    const labels = hintLabels(targets.length);
    return targets.map((target, i) => ({ ...target, label: labels[i]! }));
}

export function VimNav({ revealSidebar, phone }: { revealSidebar: () => void; phone: boolean }) {
    const navigate = useNavigate();
    const [panel, setPanel] = useState<"help" | "command" | null>(null);
    const [invalid, setInvalid] = useState(false);
    const [hints, setHints] = useState<ReturnType<typeof collectHints>>([]);
    const [prefix, setPrefix] = useState("");
    const parent = useRef<HTMLDialogElement | null>(null);
    const pending = useRef(0);
    const [search, setSearch] = useState(false);
    useEffect(() => {
        if (!search) return;
        document.querySelector<HTMLInputElement>('.sidebar input[type="search"]')?.focus();
        setSearch(false);
    }, [search]);

    function run(action: string) {
        setPanel(null);
        if (action === "help") setPanel("help");
        else if (action === "q") parent.current?.dispatchEvent(new Event("cancel", { cancelable: true }));
        else if (action === "sessions" || action === "projects" || action === "chat") {
            revealSidebar();
            setSidebarTab(action === "chat" ? "chats" : action);
            navigate("/");
        } else if (Object.hasOwn(routes, action)) navigate(routes[action as keyof typeof routes]);
        else if (action === "/") {
            revealSidebar();
            if (phone) navigate("/");
            setSearch(true);
        } else if (action === "i") document.querySelector<HTMLTextAreaElement>(".composer textarea")?.focus();
        else move(action);
    }

    useEffect(() => {
        function reset() {
            pending.current = 0;
            if (hints.length) setHints([]);
            setPrefix("");
        }
        function keydown(e: KeyboardEvent) {
            if (e.defaultPrevented || e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
            const key = e.key;
            const target = e.target instanceof Element ? e.target : document.activeElement;
            const dialog = target?.closest("dialog") ?? document.querySelector<HTMLDialogElement>("dialog[open]");
            if (panel === "command") return;
            // Composer handles both Escape transitions itself. Keep native input on touch screens.
            if (target?.closest("input, textarea, select, [contenteditable], .xterm")) {
                pending.current = 0;
                if (key === "Escape" && !target.closest(".xterm, .composer textarea") && target instanceof HTMLElement) {
                    e.preventDefault();
                    target.blur();
                }
                return;
            }
            if (hints.length) {
                if (key === "Shift") return;
                e.preventDefault();
                const typed = prefix + key;
                const matches = hints.filter(h => h.label.startsWith(typed));
                if (!matches.length || matches[0]?.label === typed) {
                    reset();
                    matches[0]?.el.click();
                } else setPrefix(typed);
                return;
            }
            if (key === "Escape" && target instanceof HTMLElement && target.closest(".sidebar") && !dialog) {
                target.blur();
                pending.current = 0;
                return;
            }
            if (dialog && key !== ":" && key !== "f") return;
            if (!dialog && document.querySelector('[aria-modal="true"], [role="dialog"]')) return;
            const chord = pending.current > Date.now();
            pending.current = 0;
            if (chord && Object.hasOwn(chords, key)) {
                e.preventDefault();
                run(chords[key as keyof typeof chords]);
            } else if (key === "g") {
                e.preventDefault();
                pending.current = Date.now() + 700;
            } else if (key === "f") {
                e.preventDefault();
                parent.current = dialog;
                setHints(collectHints(dialog ?? document));
            } else if (key === ":" || key === "?") {
                e.preventDefault();
                parent.current = dialog;
                setInvalid(false);
                setPanel(key === ":" ? "command" : "help");
            } else if (["j", "k", "G", "/", "i"].includes(key)) {
                e.preventDefault();
                run(key);
            }
        }
        window.addEventListener("keydown", keydown);
        window.addEventListener("pointerdown", reset);
        window.addEventListener("resize", reset);
        window.addEventListener("scroll", reset, true);
        return () => {
            window.removeEventListener("keydown", keydown);
            window.removeEventListener("pointerdown", reset);
            window.removeEventListener("resize", reset);
            window.removeEventListener("scroll", reset, true);
        };
    });

    return <>
        {hints.length > 0 && createPortal(hints.filter(h => h.label.startsWith(prefix)).map(h =>
            <kbd aria-hidden className="vim-hint" style={{ left: h.x, top: h.y }} key={h.label}>
                <span>{prefix}</span>{h.label.slice(prefix.length)}
            </kbd>), parent.current ?? document.body)}
        {panel === "help" && <Dialog title={t("vimMode")} closeButton onClose={() => setPanel(null)}>
            <div className="vim-help">
                {shortcuts.map(([keys, label]) => <div key={keys}><span>{t(label)}</span><kbd>{keys}</kbd></div>)}
                <strong>{t("messagePlaceholder")}</strong>
                <div><span>{t("vimMove")}</span><kbd>h j k l w b e 0 ^ $ gg G</kbd></div>
                <div><span>INSERT</span><kbd>i a I A o O</kbd></div>
                <div><span>NORMAL</span><kbd>Esc</kbd></div>
                <div><span>{t("delete")}</span><kbd>x dd dw D</kbd></div>
                <div><span>{t("edit")}</span><kbd>C</kbd></div>
                <div><span>{t("vimUndo")}</span><kbd>u</kbd></div>
            </div>
        </Dialog>}
        {panel === "command" && <Dialog title={t("vimMode")} className="vim-command" onClose={() => setPanel(null)}>
            <form onSubmit={e => {
                e.preventDefault();
                const action = command(String(new FormData(e.currentTarget).get("command")));
                if (action) run(action);
                else setInvalid(true);
            }}>
                <label>:<input name="command" aria-label={t("vimMode")} autoComplete="off" spellCheck={false}
                    placeholder="help" aria-invalid={invalid} onChange={() => setInvalid(false)} /></label>
            </form>
        </Dialog>}
    </>;
}
