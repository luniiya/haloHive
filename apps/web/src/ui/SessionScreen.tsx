import { Activity, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router";

import { machineList } from "@/sessions/newSessionModel";
import { isChatPath, pickChatMachine } from "@/sessions/chatModel";
import { readRecording } from "@/api/readRecording";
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
import { ChatIcon } from "./ChatIcon";
import { RenameDialog } from "./RenameDialog";
import { useChatAgents, useImportedHistory } from "./useChatResume";
import { agentName } from "./NewSessionScreen";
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
import { chatTargetPath, resumePlan } from "@/sessions/resumeModel";
import { followsBottom, fromBottom } from "@/sessions/followModel";
import { supportsInFlightSteer } from "@/sessions/sendModel";
import { machineTerminalEnabled } from "@/sessions/machinesModel";
import { withSummary } from "@/sessions/sessionActionsModel";
import { PillIndicator } from "./PillIndicator";
import { AgentMark, agentMarkId } from "./AgentMark";
import { Select } from "./Select";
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
    const [params, setParams] = useSearchParams();
    const [fileRequest, setFileRequest] = useState<{ relative: string; sequence: number } | null>(null);
    const panelParam = params.get("panel");
    const panel = PANELS.some((p) => p.id === panelParam) ? (panelParam as PanelId) : null;
    const terminalOpen = !panel && params.get("bottom") === "terminal";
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
    // Tool images and uploaded media are read through the session machine.
    const loadMedia = useMemo(() => {
        const machineId = meta.machineId;
        const root = meta.path ?? "";
        return sessionMediaLoader(async (path) => {
            if (!machineId) throw new Error("offline");
            const absolute = toolImageFilePath(root, path);
            if (/\.(wav|webm|mp4)$/i.test(path)) return readRecording((method, params) => sessionRpc(machineId, method, params), absolute);
            const r = await sessionRpc<{ content: string }>(machineId, "readFile", { path: absolute });
            return r.content;
        });
    }, [meta.machineId, meta.path]);
    const rawMeta = useMemo(() => parseMeta(row?.metadata), [row?.metadata]);
    const controls = useMemo(() => readControls(rawMeta), [rawMeta]);
    const commands = useMemo(() => slashCommands(rawMeta), [rawMeta]);
    const [stopping, setStopping] = useState(false);
    const chat = isChatPath(meta.path);
    const inactive = !!row && !row.active;
    const [renaming, setRenaming] = useState(false);
    const link = useMemo(() => readDirectLink(rawMeta), [rawMeta]);
    const saved = useMemo(() => chat ? readDirectLink({ directSessionV1: rawMeta.chatHistory }) : null, [chat, rawMeta]);
    const machines = useStore((s) => s.machines);
    const closedChat = chat && inactive;
    const choices = useMemo(() => closedChat ? machineList(machines ?? []) : [], [closedChat, machines]);
    const [chosenMachine, chooseMachine] = useState<string>();
    const machine = choices.find((m) => m.online && m.id === chosenMachine) ?? pickChatMachine(choices, meta.machineId);
    const machineId = machine?.online ? machine.id : undefined;
    const targetPath = machineId !== meta.machineId ? chatTargetPath(meta.path, machine?.homeDir) : meta.path;
    const lookup = closedChat && rawMeta.kind === "chat" && !link && !saved && !!machineId && !!tr?.loaded && !tr.messages.length;
    const imported = useImportedHistory({ ...meta, machineId, path: targetPath }, lookup);
    const history = link ?? saved ?? imported;
    const cutoff = saved && typeof rawMeta.chatHistoryBefore === "number" ? rawMeta.chatHistoryBefore : undefined;
    const direct = useDirectTranscript(history ?? null, cutoff);
    const lookingUp = lookup && imported === undefined;
    const historyError = (history && direct.error) || (lookup && imported === null);
    const messages = useMemo(() => {
        const synced = tr?.messages ?? [];
        if (!chat) return link ? direct.messages : synced;
        if (!history || !synced.length) return history && !direct.error ? direct.messages : synced;
        const ids = new Set(synced.map((m) => m.id));
        const prefix = direct.messages.filter((m) => !ids.has(m.id));
        return [...prefix.map((m, i) => ({ ...m, seq: i - prefix.length })), ...synced];
    }, [chat, history, link, direct.messages, direct.error, tr?.messages]);
    const older = history && (!chat || !tr?.hasOlder)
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
    }, [built.items, pendingItems, working, firstKey, request, terminalOpen]);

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
    }, [terminalOpen]);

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
        if (!canBackground || terminalOpen) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.ctrlKey && !e.altKey && !e.shiftKey && !e.metaKey && e.key.toLowerCase() === "b") {
                e.preventDefault();
                sessionRpc(id, "backgroundTasks", {}).catch(() => {});
            }
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [canBackground, id, terminalOpen]);

    const toBottom = () => {
        const el = scroller.current;
        if (!el) return;
        atBottom.current = true;
        el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    };

    const picker = useChatAgents(machineId, meta.flavor ?? meta.agentId);
    const agent = chat ? picker.selected : undefined;
    const importedId = history && history.machineId === machineId && history.providerId === agent ? history.remoteSessionId : undefined;
    const plan = resumePlan(id, closedChat ? { ...rawMeta, path: targetPath } : rawMeta, agent, importedId, machineId);
    const [resuming, setResuming] = useState(false);
    const [resumeFailed, setResumeFailed] = useState<string | null>(null);
    const prepareSend = () => {
        atBottom.current = true;
        setResumeFailed(null);
        return inactive && plan.kind === "resumable"
                ? async () => {
                      setResuming(true);
                      try {
                          if (imported && !saved) {
                              // Keep the imported prefix separate from future synced turns.
                              const before = Date.now();
                              await patchMetadata(id, (m) => ({ ...m, chatHistory: imported, chatHistoryBefore: before }));
                          }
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
        return sendMessage(id, text, prepareSend(), files);
    };
    const sendNow = (text: string, files: File[] = []) => {
        atBottom.current = true;
        setResumeFailed(null);
        void sendMessage(id, text, undefined, files, { interrupt: true });
    };
    const canSendNow = working && Boolean(row?.active) && !supportsInFlightSteer(row?.agentState);
    const composerNote = !inactive ? null : closedChat && !machineId ? t("machineOffline") : resuming ? t("resuming") : resumeFailed !== null ? [t("resumeFailed"), resumeFailed].filter(Boolean).join(" ") : t("resumeOnSend");

    const machinesLoaded = machines !== null;
    useEffect(() => {
        if (!machinesLoaded) void loadMachines().catch(() => undefined);
    }, [machinesLoaded]);
    // The daemon refuses terminals unless the machine turned web access on (ssh is for shells); say so instead of asking it.
    const terminalAllowed = machineTerminalEnabled(machines, meta.machineId);
    const setView = (view: PanelId | "terminal" | null) => {
        if (view !== "files") setFileRequest(null);
        setParams(
            (prev) => {
                const next = new URLSearchParams(prev);
                next.delete("panel");
                next.delete("bottom");
                if (view === "terminal") next.set("bottom", "terminal");
                else if (view) next.set("panel", view);
                return next;
            },
            { replace: true },
        );
    };
    const fileLinks = useMemo(() => ({
        root: meta.path ?? "",
        open(relative: string) {
            setFileRequest((prev) => ({ relative, sequence: (prev?.sequence ?? 0) + 1 }));
            setView("files");
        },
    }), [meta.path, setParams]);
    const chatOnly = !panel && !terminalOpen;
    const showChat = () => setView(null);
    const showTerminal = () => setView("terminal");
    const chatIcon = chat ? <ChatIcon icon={meta.chatIcon} size={20} /> : agentMarkId(meta.flavor) ? <AgentMark agent={agentMarkId(meta.flavor)} size={20} /> : <IconChat size={20} />;

    const title = sessionTitle(meta) || id.slice(0, 8);
    const path = hostPath(meta);
    const project = meta.machineId && meta.path ? { machineId: meta.machineId, path: meta.path } : undefined;

    return (
        <div className="session-split">
        <div className="session-col" data-terminal={terminalOpen || undefined}>
            <header className="session-head session-head-centered">
                <div className="titles">
                    {path && <div className="path">{path}</div>}
                    {chat ? (
                        <div className="title" data-testid="session-title" title={t("renameByDoubleClick")} onDoubleClick={() => setRenaming(true)}>{title}</div>
                    ) : row ? <EditableTitle sid={id} title={title} name={sessionTitle(meta)} /> : <div className="title">{title}</div>}
                </div>
                <div className="head-actions">
                <span className="status-label desktop-only">
                    <span className="dot" data-status={status} />
                    {statusLabel(status)}
                </span>
                {row && <SessionMenu row={row} meta={rawMeta} title={sessionTitle(meta)} project={project} className="desktop-only" panels={{ current: panel, onPick: setView }} />}
                </div>
            </header>
            {renaming && <RenameDialog sid={id} meta={meta} title={sessionTitle(meta)} onClose={() => setRenaming(false)} />}
            <Activity mode={terminalOpen ? "hidden" : "visible"}>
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
                        {(lookingUp || (history && !direct.loaded)) && <div className="msg-notice">{t("loading")}</div>}
                        {historyError && <div className="msg-notice">{t("directLoadFailed")}</div>}
                        {older.loaded && !lookingUp && !historyError && built.items.length === 0 && pendingItems.length === 0 && <div className="msg-notice">{t("emptyTranscript")}</div>}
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
            {link && !chat && row && !row.active ? (
                <DirectTakeover sid={id} link={link} />
            ) : inactive && plan.kind === "not-resumable" && !closedChat ? (
                <div className="composer-wrap">
                    <div className="session-notice" data-testid="session-not-resumable">
                        <strong>{t("notResumableTitle")}</strong>
                        <span>{t("notResumableBody")}</span>
                    </div>
                </div>
            ) : (
            <Composer
                hidden={terminalOpen}
                sessionId={id}
                sendDisabled={lookingUp || resuming || picker.detecting || (closedChat && (!machineId || !agent || plan.kind !== "resumable"))}
                note={composerNote}
                onSend={send}
                onSendNow={canSendNow ? sendNow : undefined}
                controls={closedChat ? (
                    <>
                        <Select className="choice" aria-label={t("machine")} value={machine?.id ?? ""} disabled={resuming || !machineId}
                            options={choices.map((m) => ({ value: m.id, label: m.host, disabled: !m.online }))}
                            onChange={(id) => { chooseMachine(id); setResumeFailed(null); }} testId="chat-machine" />
                        <Select className="choice" aria-label={t("agent")} value={agent ?? ""} disabled={resuming || picker.detecting || !machineId}
                            options={picker.agents.map((a) => ({ value: a, label: agentName(a), icon: <AgentMark agent={agentMarkId(a)} size={14} /> }))}
                            onChange={(a) => { picker.choose(a); setResumeFailed(null); }} testId="chat-agent" />
                    </>
                ) : row ? <SessionControls sessionId={id} controls={controls} agent={meta.flavor} /> : null}
                aside={row ? <UsageRings meta={rawMeta} messages={tr?.messages ?? []} /> : null}
                onStop={working && row?.active ? stop : undefined}
                onBackground={canBackground ? toBackground : undefined}
                stopping={stopping}
                commands={commands}
            />
            )}
            </Activity>
            {terminalOpen &&
                row &&
                machinesLoaded &&
                (!meta.machineId ? (
                    <p className="panel-note dock-missing">{t("terminalNoMachine")}</p>
                ) : terminalAllowed ? (
                    <TerminalDock sid={id} machineId={meta.machineId} cwd={meta.path ?? ""} active={!!row.active} onClose={showChat} />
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
                <button className="pill-tab" aria-pressed={terminalOpen} aria-label={t("liveCli")} onClick={showTerminal} data-testid="tab-terminal">
                    <IconTerminal size={20} />
                </button>
                {TAB_PANELS.map(({ id: pid, label, Icon }) => (
                    <button key={pid} className="pill-tab" aria-pressed={panel === pid} aria-label={t(label)} onClick={() => setView(panel === pid ? null : pid)} data-testid={`tab-${pid}`}>
                        <Icon size={20} />
                    </button>
                ))}
                <PillIndicator />
            </nav>
            {row && <SessionMenu row={row} meta={rawMeta} title={sessionTitle(meta)} project={project} panels={{ current: panel, onPick: setView }} />}
            </div>
        </div>
        {/* desktop: a vertical rail picks the panels and the terminal; it sits between the conversation and the open panel */}
        {/* the transcript rail (one bar per sent message) fills the empty space under the panel bubble */}
        <div className="session-side desktop-only">
        <nav className="session-rail" aria-label={t("sessionPanels")}>
            <button className="icon-btn" aria-pressed={chatOnly} aria-label={t("chat")} title={t("chat")} onClick={showChat} data-testid="open-chat">
                {chatIcon}
            </button>
            <button className="icon-btn" aria-pressed={terminalOpen} aria-label={t("liveCli")} title={t("liveCli")} onClick={showTerminal} data-testid="open-terminal">
                <IconTerminal />
            </button>
            {TAB_PANELS.map(({ id: pid, label, Icon }) => (
                <button key={pid} className="icon-btn" aria-pressed={panel === pid} aria-label={t(label)} title={t(label)} onClick={() => setView(panel === pid ? null : pid)} data-testid={`open-${pid}`}>
                    <Icon />
                </button>
            ))}
        </nav>
        {!terminalOpen && <TranscriptRail items={built.items} scroller={scroller} />}
        </div>
        {panel && <WorkspacePanel onClose={() => setView(null)} key={fileRequest?.sequence} initialFile={fileRequest?.relative} sid={id} root={meta.path ?? ""} machineId={meta.machineId ?? null} agent={meta.flavor ?? null} logPath={meta.sessionLogPath?.trim() || null} panel={panel} />}
        </div>
    );
}

function SendFailureDetail({ error }: { error?: string }) {
    const d = sendFailureDetail(error);
    return d ? <> {"key" in d ? t(d.key) : d.raw}</> : null;
}
