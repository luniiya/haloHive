import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router";

import { readVoiceNote } from "@/api/readVoiceNote";
import { t } from "@/i18n";
import { sendFailureDetail } from "@/sessions/rpcProblemModel";
import { parseMeta, readControls } from "@/sessions/controlsModel";
import { pendingRequests } from "@/sessions/permissionModel";
import { hostPath, parseMetadata, sessionStatus, sessionTitle } from "@/sessions/sessionModel";
import { abortSession, dropPending, ensureSession, loadMachines, loadOlder, markViewed, openTranscript, patchMetadata, resumeSession, retryMessage, sendMessage, sessionRpc, useStore } from "@/store/store";
import { buildTranscript, type TranscriptItem } from "@/transcript/transcriptModel";
import { TranscriptRail } from "./TranscriptRail";
import { Composer } from "./Composer";
import { PermissionCard } from "./PermissionCard";
import { SessionControls } from "./SessionControls";
import { SessionMenu } from "./SessionMenu";
import { UsageRings } from "./UsageRings";
import { IconArrowDown, IconBack, IconChat, IconClose, IconRetry, IconTerminal } from "./icons";
import { statusLabel } from "./Shell";
import { FileLinkContext, TranscriptRow } from "./Transcript";
import { TranscriptList } from "./TranscriptList";
import { sessionMediaLoader, SessionMediaLoader } from "./mediaLoader";
import { ImageGalleryProvider } from "./ImageViewer";
import { collectImages } from "./imageViewerModel";
import { toolImageFilePath } from "@/transcript/mediaModel";
import { PANELS, TAB_PANELS, WorkspacePanel, type PanelId } from "./WorkspacePanel";
import { TerminalDock } from "./TerminalDock";
import { DirectTakeover } from "./DirectTakeover";
import { useDirectTranscript } from "./useDirectTranscript";
import { readDirectLink } from "@/sessions/directModel";
import { resumePlan } from "@/sessions/resumeModel";
import { followsBottom, fromBottom } from "@/sessions/followModel";
import { supportsInFlightSteer } from "@/sessions/sendModel";
import { machineTerminalEnabled } from "@/sessions/machinesModel";
import { withSummary } from "@/sessions/sessionActionsModel";
import { PillIndicator } from "./PillIndicator";
import { AgentMark, agentMarkId } from "./AgentMark";
import { slashCommands } from "@/sessions/slashModel";

/** Header title; double-click edits it in place (Enter or leaving the field saves, Escape cancels). */
function EditableTitle({ sid, title, name }: { sid: string; title: string; name: string }) {
    const [draft, setDraft] = useState<string | null>(null);
    const [failed, setFailed] = useState(false);
    const done = useRef(false);
    const save = (value: string) => {
        if (done.current) return;
        done.current = true;
        setDraft(null);
        if (value.trim().replace(/\s+/g, " ") === name) return;
        setFailed(false);
        void patchMetadata(sid, (m) => withSummary(m, value, Date.now())).catch(() => setFailed(true));
    };
    if (draft === null)
        return (
            <div
                className="title"
                data-testid="session-title"
                data-failed={failed || undefined}
                title={failed ? t("actionFailed") : t("renameByDoubleClick")}
                onDoubleClick={() => {
                    done.current = false;
                    setDraft(name);
                }}
            >
                {title}
            </div>
        );
    return (
        <input
            className="title title-input"
            data-testid="session-title-input"
            aria-label={t("sessionName")}
            autoFocus
            maxLength={200}
            value={draft}
            onFocus={(e) => e.target.select()}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={() => save(draft)}
            onKeyDown={(e) => {
                if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    save(draft);
                } else if (e.key === "Escape") {
                    e.preventDefault();
                    done.current = true;
                    setDraft(null);
                }
            }}
        />
    );
}

export function SessionScreen() {
    const { id = "" } = useParams();
    return <SessionView key={id} id={id} />;
}

function SessionView({ id }: { id: string }) {
    const row = useStore((s) => s.sessions[id]);
    const tr = useStore((s) => s.transcripts[id]);

    useEffect(() => {
        void openTranscript(id).catch(() => undefined);
    }, [id]);

    const listLoaded = useStore((s) => s.sessionsLoaded);
    const missing = listLoaded && !row;
    useEffect(() => {
        if (missing) void ensureSession(id).catch(() => undefined);
    }, [id, missing]);

    // seeing the session marks it read; re-run as new messages arrive and when the tab comes back
    const seq = row?.seq;
    useEffect(() => {
        if (seq === undefined) return;
        const mark = () => document.visibilityState === "visible" && void markViewed(id);
        mark();
        document.addEventListener("visibilitychange", mark);
        return () => document.removeEventListener("visibilitychange", mark);
    }, [id, seq]);

    const meta = useMemo(() => parseMetadata(row?.metadata), [row?.metadata]);
    // Tool images and uploaded audio are read through the session machine.
    const loadMedia = useMemo(() => {
        const machineId = meta.machineId;
        const root = meta.path ?? "";
        return sessionMediaLoader(async (path) => {
            if (!machineId) throw new Error("offline");
            const absolute = toolImageFilePath(root, path);
            if (/\.wav$/i.test(path)) return readVoiceNote((method, params) => sessionRpc(machineId, method, params), absolute);
            const r = await sessionRpc<{ content: string }>(machineId, "readFile", { path: absolute });
            return r.content;
        });
    }, [meta.machineId, meta.path]);
    const rawMeta = useMemo(() => parseMeta(row?.metadata), [row?.metadata]);
    const controls = useMemo(() => readControls(rawMeta), [rawMeta]);
    const commands = useMemo(() => slashCommands(rawMeta), [rawMeta]);
    const [stopping, setStopping] = useState(false);
    // a direct session reads the provider transcript from the machine, not haloHive messages
    const link = useMemo(() => readDirectLink(rawMeta), [rawMeta]);
    const direct = useDirectTranscript(link);
    const messages = link ? direct.messages : (tr?.messages ?? []);
    const older = link
        ? { has: direct.hasOlder, loading: direct.loadingOlder, load: direct.loadOlder, loaded: direct.loaded }
        : { has: !!tr?.hasOlder, loading: !!tr?.loadingOlder, load: () => loadOlder(id), loaded: !!tr?.loaded };
    const built = useMemo(() => buildTranscript(messages), [messages]);
    const galleryImages = useMemo(() => collectImages(built.items), [built.items]);
    const status = row ? sessionStatus(row) : "offline";
    const working = status === "working" || (built.working && status !== "offline");

    const pendingItems = useMemo<TranscriptItem[]>(
        () => (tr?.pending ?? []).map((p) => ({ kind: "user", key: `pending-${p.localId}`, seq: Infinity, text: p.text, pending: !p.failed, sending: p.sending, ...(p.files ? { files: p.files } : {}) })),
        [tr?.pending],
    );
    const requests = useMemo(() => pendingRequests(row?.agentState), [row?.agentState]);
    const request = requests[0];
    const failed = (tr?.pending ?? []).filter((p) => p.failed);
    const last = built.items[built.items.length - 1];
    const replyKey = !working && !request && pendingItems.length === 0 && last?.kind === "text" ? last.key : null;

    // ---- scrolling: follow the bottom while the reader is there; keep position when older pages load ----
    const scroller = useRef<HTMLDivElement>(null);
    const content = useRef<HTMLDivElement>(null);
    const atBottom = useRef(true);
    const lastTop = useRef(0);
    const [away, setAway] = useState(false);
    const anchor = useRef<{ height: number; top: number } | null>(null);
    const firstKey = built.items[0]?.key;
    const prevFirstKey = useRef(firstKey);

    const onScroll = () => {
        const el = scroller.current;
        if (!el) return;
        atBottom.current = followsBottom(atBottom.current, lastTop.current, el);
        lastTop.current = el.scrollTop;
        setAway(fromBottom(el) > 400);
        if (el.scrollTop < 200 && older.has && !older.loading) {
            anchor.current = { height: el.scrollHeight, top: el.scrollTop };
            void older.load();
        }
    };

    useLayoutEffect(() => {
        const el = scroller.current;
        if (!el) return;
        if (anchor.current && prevFirstKey.current !== firstKey) {
            el.scrollTop = anchor.current.top + (el.scrollHeight - anchor.current.height);
            anchor.current = null;
        } else if (atBottom.current) {
            el.scrollTop = el.scrollHeight;
        }
        prevFirstKey.current = firstKey;
    }, [built.items, pendingItems, working, firstKey, request]);

    // the keyboard, a growing composer or a late image change the sizes without a new message: stay on the end
    useEffect(() => {
        const el = scroller.current;
        if (!el || !content.current || typeof ResizeObserver === "undefined") return;
        const ro = new ResizeObserver(() => {
            if (atBottom.current) el.scrollTop = el.scrollHeight;
        });
        ro.observe(el);
        ro.observe(content.current);
        return () => ro.disconnect();
    }, []);

    useEffect(() => {
        if (!working) setStopping(false);
    }, [working]);

    const stop = () => {
        setStopping(true);
        abortSession(id).catch(() => setStopping(false));
    };

    // Ctrl+B, as in the Claude Code terminal: running Bash commands and subagents go to the background, the turn goes on
    const canBackground = working && Boolean(row?.active) && meta.flavor === "claude";
    const toBackground = () => {
        sessionRpc(id, "backgroundTasks", {}).catch(() => {});
    };
    useEffect(() => {
        if (!canBackground) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.ctrlKey && !e.altKey && !e.shiftKey && !e.metaKey && e.key.toLowerCase() === "b") {
                e.preventDefault();
                sessionRpc(id, "backgroundTasks", {}).catch(() => {});
            }
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [canBackground, id]);

    const toBottom = () => {
        const el = scroller.current;
        if (!el) return;
        atBottom.current = true;
        el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    };

    // an inactive session comes back when you send to it, if its agent saved a session id to restore
    const plan = useMemo(() => resumePlan(id, rawMeta), [id, rawMeta]);
    const inactive = !!row && !row.active;
    const [resuming, setResuming] = useState(false);
    const [resumeFailed, setResumeFailed] = useState<string | null>(null);
    const prepareSend = () => {
        atBottom.current = true;
        setResumeFailed(null);
        return inactive && plan.kind === "resumable"
                ? async () => {
                      setResuming(true);
                      try {
                          await resumeSession(plan);
                      } catch (e) {
                          setResumeFailed(e instanceof Error ? e.message : "");
                          throw e;
                      } finally {
                          setResuming(false);
                      }
                  }
                : undefined;
    };
    const send = (text: string, files: File[] = []) => {
        void sendMessage(id, text, prepareSend(), files);
    };
    const sendNow = (text: string, files: File[] = []) => {
        atBottom.current = true;
        setResumeFailed(null);
        void sendMessage(id, text, undefined, files, { interrupt: true });
    };
    const canSendNow = working && Boolean(row?.active) && !supportsInFlightSteer(row?.agentState);
    const composerNote = !inactive ? null : resuming ? t("resuming") : resumeFailed !== null ? [t("resumeFailed"), resumeFailed].filter(Boolean).join(" ") : t("resumeOnSend");

    const [params, setParams] = useSearchParams();
    const [fileRequest, setFileRequest] = useState<{ relative: string; sequence: number } | null>(null);
    const panelParam = params.get("panel");
    const panel = PANELS.some((p) => p.id === panelParam) ? (panelParam as PanelId) : null;
    const machines = useStore((s) => s.machines);
    const machinesLoaded = machines !== null;
    useEffect(() => {
        if (!machinesLoaded) void loadMachines().catch(() => undefined);
    }, [machinesLoaded]);
    // The daemon refuses terminals unless the machine turned web access on (ssh is for shells); say so instead of asking it.
    const terminalAllowed = machineTerminalEnabled(machines, meta.machineId);
    const terminalOpen = params.get("bottom") === "terminal";
    const setView = (v: { panel?: PanelId | null; terminal?: boolean }) => {
        if (v.panel !== undefined && v.panel !== "files") setFileRequest(null);
        setParams(
            (prev) => {
                const next = new URLSearchParams(prev);
                if (v.panel !== undefined) {
                    if (v.panel) next.set("panel", v.panel);
                    else next.delete("panel");
                }
                if (v.terminal !== undefined) {
                    if (v.terminal) next.set("bottom", "terminal");
                    else next.delete("bottom");
                }
                return next;
            },
            { replace: true },
        );
    };
    const fileLinks = useMemo(() => ({
        root: meta.path ?? "",
        open(relative: string) {
            setFileRequest((prev) => ({ relative, sequence: (prev?.sequence ?? 0) + 1 }));
            setView({ panel: "files" });
        },
    }), [meta.path, setParams]);
    const setPanel = (p: PanelId | null) => setView({ panel: p });
    const setTerminal = (open: boolean) => setView({ terminal: open });
    const chatOnly = !panel && !terminalOpen;
    const showChat = () => setView({ panel: null, terminal: false });
    const chatIcon = agentMarkId(meta.flavor) ? <AgentMark agent={agentMarkId(meta.flavor)} size={20} /> : <IconChat size={20} />;

    const title = sessionTitle(meta) || id.slice(0, 8);
    const path = hostPath(meta);
    const project = meta.machineId && meta.path ? { machineId: meta.machineId, path: meta.path } : undefined;

    return (
        <div className="session-split">
        <div className="session-col" data-terminal={terminalOpen || undefined}>
            <header className="session-head session-head-centered">
                <div className="titles">
                    {path && <div className="path">{path}</div>}
                    {row ? <EditableTitle sid={id} title={title} name={sessionTitle(meta)} /> : <div className="title">{title}</div>}
                </div>
                <div className="head-actions">
                <span className="status-label desktop-only">
                    <span className="dot" data-status={status} />
                    {statusLabel(status)}
                </span>
                {row && <SessionMenu row={row} meta={rawMeta} title={sessionTitle(meta)} project={project} className="desktop-only" panels={{ current: panel, onPick: setPanel }} />}
                </div>
            </header>
            <div className="scroller-wrap">
            <div className="scroller" ref={scroller} onScroll={onScroll}>
                <div className="column" ref={content}>
                    {older.has && (
                        <div className="load-older">
                            <button className="btn" disabled={older.loading} onClick={() => void older.load()}>
                                {t("loadOlder")}
                            </button>
                        </div>
                    )}
                    <div className="transcript">
                        {link && direct.error && <div className="msg-notice">{t("directLoadFailed")}</div>}
                        {older.loaded && !(link && direct.error) && built.items.length === 0 && pendingItems.length === 0 && <div className="msg-notice">{t("emptyTranscript")}</div>}
                        <SessionMediaLoader.Provider value={loadMedia}>
                            <ImageGalleryProvider images={galleryImages}>
                                <FileLinkContext.Provider value={fileLinks}>
                                    <TranscriptList items={built.items} home={meta.homeDir} replyKey={replyKey ?? undefined} onReply={send} />
                                </FileLinkContext.Provider>
                            </ImageGalleryProvider>
                        </SessionMediaLoader.Provider>
                        {pendingItems.map((item) => (
                            <TranscriptRow key={item.key} item={item} />
                        ))}
                        {failed.map((p) => (
                            <div key={p.localId} className="msg-user-failed">
                                {t(p.notDelivered ? "notDelivered" : "sendFailed")}{!p.notDelivered && <SendFailureDetail error={p.error} />}
                                <button className="icon-btn" aria-label={t("retry")} title={t("retry")} onClick={() => void retryMessage(id, p.localId, prepareSend())}>
                                    <IconRetry />
                                </button>
                                <button className="icon-btn" aria-label={t("dismiss")} title={t("dismiss")} onClick={() => dropPending(id, p.localId)}>
                                    <IconClose />
                                </button>
                            </div>
                        ))}
                    </div>
                </div>
            </div>
            {away && (
                <button className="to-bottom" onClick={toBottom} aria-label={t("scrollToBottom")} title={t("scrollToBottom")} data-testid="to-bottom">
                    <IconArrowDown />
                </button>
            )}
            </div>
            {request && (
                <div className="permission-wrap">
                    <PermissionCard key={request.id + (request.occurrenceId ?? "")} sessionId={id} request={request} home={meta.homeDir} />
                </div>
            )}
            {link && row && !row.active ? (
                <DirectTakeover sid={id} link={link} />
            ) : inactive && plan.kind === "not-resumable" ? (
                <div className="composer-wrap">
                    <div className="session-notice" data-testid="session-not-resumable">
                        <strong>{t("notResumableTitle")}</strong>
                        <span>{t("notResumableBody")}</span>
                    </div>
                </div>
            ) : (
            <Composer
                sessionId={id}
                note={composerNote}
                onSend={send}
                onSendNow={canSendNow ? sendNow : undefined}
                controls={row ? <SessionControls sessionId={id} controls={controls} agent={meta.flavor} /> : null}
                aside={row ? <UsageRings meta={rawMeta} messages={tr?.messages ?? []} /> : null}
                onStop={working && row?.active ? stop : undefined}
                onBackground={canBackground ? toBackground : undefined}
                stopping={stopping}
                commands={commands}
            />
            )}
            {terminalOpen &&
                row &&
                machinesLoaded &&
                (!meta.machineId ? (
                    <p className="panel-note dock-missing">{t("terminalNoMachine")}</p>
                ) : terminalAllowed ? (
                    <TerminalDock sid={id} machineId={meta.machineId} cwd={meta.path ?? ""} active={!!row.active} onClose={() => setTerminal(false)} />
                ) : (
                    <p className="panel-note dock-missing" data-testid="terminal-off">
                        {t("terminalOff")} <code className="mono">hh terminal on</code>
                    </p>
                ))}
            {/* phone: back sits beside the tab bar, within thumb reach */}
            <div className="tab-row mobile-only">
            <Link to="/" className="tab-back" aria-label={t("back")} title={t("back")} data-testid="tab-back">
                <IconBack size={20} />
            </Link>
            <nav className="pill-tabs tab-bar" aria-label={t("sessionViews")}>
                <button className="pill-tab" aria-pressed={chatOnly} aria-label={t("chat")} onClick={showChat} data-testid="tab-chat">
                    {chatIcon}
                </button>
                <button className="pill-tab" aria-pressed={terminalOpen && !panel} aria-label={t("liveCli")} onClick={() => setView({ panel: null, terminal: !terminalOpen || !!panel })} data-testid="tab-terminal">
                    <IconTerminal size={20} />
                </button>
                {TAB_PANELS.map(({ id: pid, label, Icon }) => (
                    <button key={pid} className="pill-tab" aria-pressed={panel === pid} aria-label={t(label)} onClick={() => setView({ panel: panel === pid ? null : pid, terminal: false })} data-testid={`tab-${pid}`}>
                        <Icon size={20} />
                    </button>
                ))}
                <PillIndicator />
            </nav>
            {row && <SessionMenu row={row} meta={rawMeta} title={sessionTitle(meta)} project={project} panels={{ current: panel, onPick: (p) => setView({ panel: p, terminal: false }) }} />}
            </div>
        </div>
        {/* desktop: a vertical rail picks the panels and the terminal; it sits between the conversation and the open panel */}
        {/* the transcript rail (one bar per sent message) fills the empty space under the panel bubble */}
        <div className="session-side desktop-only">
        <nav className="session-rail" aria-label={t("sessionPanels")}>
            <button className="icon-btn" aria-pressed={chatOnly} aria-label={t("chat")} title={t("chat")} onClick={showChat} data-testid="open-chat">
                {chatIcon}
            </button>
            <button className="icon-btn" aria-pressed={terminalOpen} aria-label={t("liveCli")} title={t("liveCli")} onClick={() => setTerminal(!terminalOpen)} data-testid="open-terminal">
                <IconTerminal />
            </button>
            {TAB_PANELS.map(({ id: pid, label, Icon }) => (
                <button key={pid} className="icon-btn" aria-pressed={panel === pid} aria-label={t(label)} title={t(label)} onClick={() => setPanel(panel === pid ? null : pid)} data-testid={`open-${pid}`}>
                    <Icon />
                </button>
            ))}
        </nav>
        <TranscriptRail items={built.items} scroller={scroller} />
        </div>
        {panel && <WorkspacePanel onClose={() => setPanel(null)} key={fileRequest?.sequence} initialFile={fileRequest?.relative} sid={id} root={meta.path ?? ""} machineId={meta.machineId ?? null} agent={meta.flavor ?? null} logPath={meta.sessionLogPath?.trim() || null} panel={panel} />}
        </div>
    );
}

function SendFailureDetail({ error }: { error?: string }) {
    const d = sendFailureDetail(error);
    return d ? <> {"key" in d ? t(d.key) : d.raw}</> : null;
}
