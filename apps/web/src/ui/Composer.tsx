import { useLayoutEffect, useMemo, useRef, useState, type ClipboardEvent, type DragEvent, type FormEvent, type KeyboardEvent, type ReactNode } from "react";

import { useVimComposer } from "./useVimComposer";
import { recordNote } from "@/voice/recordNote";
import { NOTE_SECONDS } from "@/voice/voiceNoteModel";
import { t } from "@/i18n";
import { MAX_ATTACHMENT_BYTES } from "@/sessions/attachmentsModel";
import { imageToken, insertToken, nextPasteNumber, pastedImageName, pastedTextName, removeToken, shouldCollapse, textToken } from "@/sessions/pasteModel";
import { enterSends } from "@/sessions/settingsModel";
import { applyCommand, matchCommands, slashQuery, type SlashCommand } from "@/sessions/slashModel";
import { useAccountSettings } from "@/store/accountSettings";
import { coarsePointer } from "./pointer";
import { FileChips } from "./FileChips";
import { LiveCamera } from "./LiveCamera";
import { AttachMenu } from "./AttachMenu";
import { ScrollStrip } from "./ScrollStrip";
import { IconBolt, IconCamera, IconMic, IconTrash, IconSend, IconStop, IconToBackground } from "./icons";

const DRAFT_KEY = (sid: string) => `halohive.draft.${sid}`;

/** An attached file and, for a pasted image or long text, its `[Image #n]` / `[Pasted text #n]` marker in the text. */
type Attached = { file: File; token?: string; voice?: boolean; silent?: boolean };

function SilentNotePreview({ file }: { file: File }) {
    const player = useRef<HTMLAudioElement>(null);
    useLayoutEffect(() => {
        const url = URL.createObjectURL(file);
        player.current!.src = url;
        return () => URL.revokeObjectURL(url);
    }, [file]);
    return (
        <div className="note-preview">
            <span role="alert">{t("noVoiceDetected")}</span>
            <audio controls ref={player} aria-label={file.name} />
        </div>
    );
}

type Props = {
    sessionId: string;
    hidden?: boolean;
    sendDisabled?: boolean;
    note?: string | null;
    onSend: (text: string, files: File[]) => void | Promise<boolean | undefined>;
    /** Set while the agent works and cannot steer mid-turn: interrupts the turn and sends immediately (Alt+Enter). */
    onSendNow?: (text: string, files: File[]) => void;
    /** Chips shown under the text field (mode, model). */
    controls?: ReactNode;
    /** Shown at the right end of the bar, next to the send button (usage rings). */
    aside?: ReactNode;
    /** Set while the agent works and the input is empty: the button stops the turn instead of sending. */
    onStop?: () => void;
    /** Moves the agent's running commands to the background (Ctrl+B); shown beside Stop. */
    onBackground?: () => void;
    stopping?: boolean;
    /** Slash commands offered while the message starts with `/`. */
    commands?: readonly SlashCommand[];
};

export function Composer({ sessionId, hidden, sendDisabled, note, onSend, onSendNow, controls, aside, onStop, onBackground, stopping, commands }: Props) {
    const { settings } = useAccountSettings();
    const [text, setText] = useState(() => sessionStorage.getItem(DRAFT_KEY(sessionId)) ?? "");
    const ref = useRef<HTMLTextAreaElement>(null);
    const [files, setFiles] = useState<Attached[]>([]);
    const [tooLarge, setTooLarge] = useState<string | null>(null);
    const [camera, setCamera] = useState(false);
    useLayoutEffect(() => { if (hidden) setCamera(false); }, [hidden]);
    const [dragging, setDragging] = useState(false);
    const [caret, setCaret] = useState(0);
    const [active, setActive] = useState(0);
    // Escape (or leaving the field) hides the list until the typed word changes
    const [dismissed, setDismissed] = useState<string | null>(null);
    const update = (v: string, at = v.length) => {
        setText(v);
        setCaret(at);
        setActive(0);
        if (v) sessionStorage.setItem(DRAFT_KEY(sessionId), v);
        else sessionStorage.removeItem(DRAFT_KEY(sessionId));
    };

    const vim = useVimComposer(ref, update);
    const query = slashQuery(text, caret);
    const matches = useMemo(() => (commands && query !== null ? matchCommands(commands, query) : []), [commands, query]);
    const suggesting = !vim.normal && matches.length > 0 && dismissed !== query;
    const list = useRef<HTMLDivElement>(null);
    useLayoutEffect(() => {
        list.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView?.({ block: "nearest" });
    }, [active, suggesting]);

    /** Keeps the files under the size cap; returns the ones kept. */
    const addFiles = (list: FileList | readonly File[] | null, tokens: readonly (string | undefined)[] = []): Attached[] => {
        const picked = Array.from(list ?? []).map((file, i) => ({ file, token: tokens[i] }));
        if (!picked.length) return [];
        const big = picked.find((a) => a.file.size > MAX_ATTACHMENT_BYTES);
        setTooLarge(big ? t("fileTooLarge").replace("{name}", big.file.name) : null);
        const kept = picked.filter((a) => a.file.size <= MAX_ATTACHMENT_BYTES);
        setFiles((prev) => [...prev, ...kept]);
        return kept;
    };
    // Pasted images get a numbered `[Image #n]` marker at the caret; long pasted text becomes an attached .txt file with one.
    const onPaste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
        const el = e.currentTarget;
        let start = el.selectionStart;
        let end = el.selectionEnd;
        let draft = text;
        let n = nextPasteNumber(draft, files.map((a) => a.token));
        const put = (token: string) => {
            const next = insertToken(draft, start, end, token);
            draft = next.text;
            start = end = next.caret;
        };
        const pasted = Array.from(e.clipboardData.files);
        if (pasted.length) {
            e.preventDefault();
            const tokens: (string | undefined)[] = [];
            const renamed = pasted.map((f) => {
                if (!f.type.startsWith("image/")) return tokens.push(undefined), f;
                const k = n++;
                tokens.push(imageToken(k));
                return new File([f], pastedImageName(f.name, f.type, k), { type: f.type, lastModified: f.lastModified });
            });
            for (const a of addFiles(renamed, tokens)) if (a.token) put(a.token);
        } else {
            const plain = e.clipboardData.getData("text/plain");
            if (!shouldCollapse(plain)) return;
            e.preventDefault();
            const token = textToken(n, plain);
            const file = new File([plain], pastedTextName(n), { type: "text/plain" });
            for (const a of addFiles([file], [token])) if (a.token) put(a.token);
        }
        if (draft === text) return;
        update(draft, start);
        requestAnimationFrame(() => ref.current?.setSelectionRange(start, start));
    };
    const removeFile = (i: number) => {
        const gone = files[i];
        setFiles((prev) => prev.filter((_, j) => j !== i));
        if (gone?.token) update(removeToken(text, gone.token), caret);
    };
    const onDrop = (e: DragEvent) => {
        if (!e.dataTransfer.files.length) return;
        e.preventDefault();
        setDragging(false);
        addFiles(e.dataTransfer.files);
    };
    const onDragOver = (e: DragEvent) => {
        if (!e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        setDragging(true);
    };

    // the field grows with its text (up to the CSS max-height), also when its width changes
    useLayoutEffect(() => {
        const el = ref.current;
        if (!el) return;
        const fit = () => {
            el.style.height = "auto";
            el.style.height = `${el.scrollHeight}px`;
            // a bar only when the text really outgrows the max height: scrollHeight rounds a 36.5px line down, which
            // would otherwise leave a scrollbar on an empty one-line field
            el.style.overflowY = el.scrollHeight - el.clientHeight > 1 ? "auto" : "hidden";
        };
        fit();
        if (typeof ResizeObserver === "undefined") return;
        let width = el.clientWidth;
        const ro = new ResizeObserver(() => {
            if (el.clientWidth === width) return;
            width = el.clientWidth;
            fit();
        });
        ro.observe(el);
        return () => ro.disconnect();
    }, [text]);

    const recorder = useRef<ReturnType<typeof recordNote> | null>(null);
    const [elapsed, setElapsed] = useState<number | null>(null);
    const [bars, setBars] = useState(0);
    const [recordFailed, setRecordFailed] = useState(false);
    const cancelRecording = () => {
        recorder.current?.close();
        recorder.current = null;
        setElapsed(null);
    };
    useLayoutEffect(() => {
        const cancel = () => cancelRecording();
        window.addEventListener("pagehide", cancel);
        return () => {
            window.removeEventListener("pagehide", cancel);
            cancel();
        };
    }, [sessionId]);

    const startRecording = () => {
        if (recorder.current) return;
        setRecordFailed(false);
        setBars(0);
        setElapsed(-1);
        recorder.current = recordNote(setElapsed, () => {
            cancelRecording();
            setRecordFailed(true);
        }, level => setBars(Math.ceil(level * 7)));
    };

    useLayoutEffect(() => {
        let timer: number | undefined;
        let releaseTimer: number | undefined;
        let deferredStart: (() => void) | undefined;
        let held: typeof recorder.current = null;
        // Blur may finish the note before the browser delivers the last repeats.
        let ownsSpace = false;
        const clearTimers = () => {
            window.clearTimeout(timer);
            window.clearTimeout(releaseTimer);
            releaseTimer = undefined;
            deferredStart = undefined;
            timer = undefined;
        };
        const release = () => {
            clearTimers();
            // Another gesture may have cancelled or sent this note already.
            if (held && recorder.current === held) {
                const file = held.finish();
                recorder.current = null;
                setElapsed(null);
                const silent = held.silent;
                if (file) setFiles(prev => [...prev, { file, voice: true, silent }]);
            }
            held = null;
        };
        const down = (e: globalThis.KeyboardEvent) => {
            if (e.code !== "Space") {
                if (timer !== undefined) release();
                return;
            }
            // X11 auto-repeat can deliver a keyup/keydown pair, even without repeat.
            if (releaseTimer !== undefined) {
                e.preventDefault();
                window.clearTimeout(releaseTimer);
                releaseTimer = undefined;
                deferredStart?.();
                deferredStart = undefined;
                return;
            }
            if (ownsSpace && (e.repeat || timer !== undefined || held)) {
                e.preventDefault();
                return;
            }
            ownsSpace = false; // A fresh press after a missed keyup.
            if (e.defaultPrevented || e.repeat || e.isComposing || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || recorder.current) return;
            const field = ref.current;
            if (!field || (e.target !== field && e.target !== document.body && e.target !== document)) return;
            if (document.querySelector('dialog[open], [role="dialog"], [aria-modal="true"]')) return;
            // Keep native taps (including a leading space) in the editor.
            if (e.target === field) {
                if (field.value || field.dataset.vimNormal) return;
            } else {
                e.preventDefault();
            }
            ownsSpace = true;
            const begin = () => {
                timer = undefined;
                if (recorder.current || document.hidden) return;
                if (e.target === field) {
                    if (field.value && field.value !== " ") return;
                    if (field.value) update("");
                }
                startRecording();
                held = recorder.current;
            };
            timer = window.setTimeout(() => {
                // A real tap ending just before 300 ms must never open the mic.
                if (releaseTimer !== undefined) deferredStart = begin;
                else begin();
            }, 300);
        };
        const up = (e: globalThis.KeyboardEvent) => {
            if (e.code !== "Space" || !ownsSpace) return;
            e.preventDefault();
            if (!held && timer === undefined) {
                ownsSpace = false;
                return;
            }
            if (releaseTimer !== undefined) return;
            releaseTimer = window.setTimeout(() => {
                ownsSpace = false;
                release();
            }, 80);
        };
        // Changing controls can cancel a pending shortcut, but isn't a key release.
        const focusIn = () => {
            if (timer !== undefined) release();
        };
        const visibility = () => { if (document.hidden) release(); };
        window.addEventListener("keydown", down, true);
        window.addEventListener("keyup", up, true);
        window.addEventListener("blur", release);
        window.addEventListener("pagehide", release);
        document.addEventListener("visibilitychange", visibility);
        document.addEventListener("focusin", focusIn);
        return () => {
            clearTimers();
            window.removeEventListener("keydown", down, true);
            window.removeEventListener("keyup", up, true);
            window.removeEventListener("blur", release);
            window.removeEventListener("pagehide", release);
            document.removeEventListener("visibilitychange", visibility);
            document.removeEventListener("focusin", focusIn);
        };
    }, [sessionId]);

    const deliver = (fn: (text: string, files: File[]) => void) => {
        if (sendDisabled || elapsed === -1) return;
        const active = recorder.current;
        const voice = active?.finish();
        if (recorder.current) cancelRecording();
        if (voice && active?.silent) {
            setFiles(prev => [...prev, { file: voice, voice: true, silent: true }]);
            return;
        }
        const value = text.trim() || (voice || files.some(a => a.voice) ? t("voiceMessage") : "");
        const attachments = files.map(a => a.file);
        if (voice) attachments.push(voice);
        if (!value && !attachments.length) return;
        fn(value, attachments);
        vim.clear();
        update("");
        setFiles([]);
        setTooLarge(null);
        ref.current?.focus();
    };

    const submit = (e?: FormEvent) => {
        e?.preventDefault();
        deliver(onSend);
    };

    const submitNow = () => {
        if (onSendNow) deliver(onSendNow);
    };

    const pickCommand = (c: SlashCommand) => {
        const next = applyCommand(text, caret, c.command);
        update(next.text, next.caret);
        requestAnimationFrame(() => {
            ref.current?.focus();
            ref.current?.setSelectionRange(next.caret, next.caret);
        });
    };

    const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
        if (vim.onKeyDown(e)) return;
        if (suggesting && !e.nativeEvent.isComposing) {
            const n = matches.length;
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                setActive((i) => (i + (e.key === "ArrowDown" ? 1 : n - 1)) % n);
                return;
            }
            if (e.key === "Tab" || (e.key === "Enter" && !e.shiftKey)) {
                e.preventDefault();
                const c = matches[Math.min(active, n - 1)];
                if (c) pickCommand(c);
                return;
            }
            if (e.key === "Escape") {
                e.preventDefault();
                setDismissed(query);
                return;
            }
        }
        if (e.key === "Enter" && e.altKey && !e.shiftKey && !e.nativeEvent.isComposing && onSendNow) {
            e.preventDefault();
            submitNow();
            return;
        }
        // Enter sends unless turned off in settings (keyboard and touch screens have separate settings); Shift+Enter is a newline.
        if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && enterSends(settings ?? {}, coarsePointer())) {
            e.preventDefault();
            submit();
        }
    };

    const empty = !text.trim() && !files.length;
    const showStop = Boolean(onStop) && empty;

    return (
        <div className="composer-wrap">
            {note && <p className="composer-note">{note}</p>}
            {recordFailed && <p role="alert" className="composer-note">{t("recordAudioFailed")}</p>}
            {tooLarge && <p className="composer-note">{tooLarge}</p>}
            {camera && !hidden && <LiveCamera key={sessionId} onClose={() => setCamera(false)} onSend={onSend} />}
            <form
                className="composer"
                data-dragging={dragging}
                onSubmit={submit}
                onDrop={onDrop}
                onDragOver={onDragOver}
                onDragLeave={() => setDragging(false)}
            >
                {suggesting && (
                    <div className="slash-list" role="listbox" ref={list} aria-label={t("slashCommands")} data-testid="slash-list">
                        {matches.map((c, i) => (
                            <button
                                key={c.command}
                                type="button"
                                role="option"
                                className="slash-item"
                                data-index={i}
                                aria-selected={i === active}
                                tabIndex={-1}
                                onPointerDown={(e) => e.preventDefault()}
                                onPointerEnter={() => setActive(i)}
                                onClick={() => pickCommand(c)}
                            >
                                <span className="slash-name">/{c.command}</span>
                                {c.description && <span className="slash-desc">{c.description}</span>}
                            </button>
                        ))}
                    </div>
                )}
                {files.length > 0 && <FileChips files={files.map(({ file }) => ({ name: file.name, sizeBytes: file.size }))} onRemove={removeFile} />}
                {files.map(({ file, silent }, index) => silent && <SilentNotePreview key={index} file={file} />)}
                {vim.enabled && <span className="vim-mode" data-normal={vim.normal}>{vim.normal ? "NORMAL" : "INSERT"}</span>}
                <textarea
                    data-vim-normal={vim.normal || undefined}
                    ref={ref}
                    rows={1}
                    value={text}
                    placeholder={t("messagePlaceholder")}
                    aria-label={t("messagePlaceholder")}
                    onChange={(e) => update(e.target.value, e.target.selectionStart)}
                    onSelect={(e) => setCaret(e.currentTarget.selectionStart)}
                    onBlur={() => { vim.onBlur(); setDismissed(query); }}
                    onFocus={() => setDismissed(null)}
                    aria-expanded={suggesting}
                    aria-autocomplete="list"
                    onKeyDown={onKeyDown}
                    onPaste={onPaste}
                />
                {elapsed !== null ? (
                    <div className="composer-bar note-bar">
                        <button className="icon-btn" type="button" aria-label={t("cancel")} title={t("cancel")} onClick={cancelRecording}>
                            <IconTrash />
                        </button>
                        <span role="timer" data-recording={elapsed >= 0 && elapsed < NOTE_SECONDS}>
                            {elapsed < 0 ? t("loading") : Math.floor(elapsed / 60) + ":" + String(elapsed % 60).padStart(2, "0")}
                            <span className="note-meter" aria-hidden="true">
                                {[1, 2, 3, 4, 5, 6, 7].map(n => (
                                    <i key={n} style={{ height: 4 + 2 * n }} data-lit={elapsed < NOTE_SECONDS && n <= bars} />
                                ))}
                            </span>
                        </span>
                        <button className="btn btn-primary send" type="submit" disabled={sendDisabled || elapsed < 0} aria-label={t("send")} title={t("send")}>
                            <IconSend />
                        </button>
                    </div>
                ) : (
                    <div className="composer-bar">
                        <ScrollStrip className="composer-controls">
                            <AttachMenu onCamera={() => setCamera(true)} onFiles={(list) => addFiles(list)} />
                            <button className="icon-btn note-mic" type="button" aria-label={t("recordAudio")} title={t("recordAudio")} onClick={startRecording}>
                                <IconMic size={20} />
                            </button>
                            <button type="button" className="icon-btn" aria-label={t("liveCamera")} title={t("liveCamera")}
                                aria-expanded={camera} onClick={() => setCamera(true)}>
                                <IconCamera size={20} />
                            </button>
                            {controls}
                        </ScrollStrip>
                        {aside}
                        {showStop && onBackground && (
                            <button
                                className="btn send stop"
                                type="button"
                                data-testid="to-background"
                                onClick={onBackground}
                                aria-label={t("toBackground")}
                                title={t("toBackground")}
                            >
                                <IconToBackground />
                            </button>
                        )}
                        {showStop ? (
                            <button
                                className="btn send stop"
                                type="button"
                                data-testid="stop"
                                disabled={stopping}
                                onClick={onStop}
                                aria-label={t("stop")}
                                title={t("stop")}
                            >
                                <IconStop />
                            </button>
                        ) : (
                            <>
                                {onSendNow && !empty && (
                                    <button
                                        className="btn send stop"
                                        type="button"
                                        data-testid="send-now"
                                        onClick={submitNow}
                                        aria-label={t("sendNow")}
                                        title={t("sendNowHint")}
                                    >
                                        <IconBolt />
                                    </button>
                                )}
                                <button className="btn btn-primary send" type="submit" disabled={sendDisabled || empty} aria-label={t("send")} title={t("send")}>
                                    <IconSend />
                                </button>
                            </>
                        )}
                    </div>
                )}
            </form>
        </div>
    );
}
