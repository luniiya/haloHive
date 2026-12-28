// What a clicked agent shows: its conversation while it is busy, else its ID card; with either, its inventory. A card floating over the room on desktop, a popup on a phone.

import { useEffect, useMemo, useRef } from "react";
import { Link } from "react-router";

import { locale, t, type MessageKey } from "@/i18n";
import { activityAt, displayPath, parseMetadata, relativeTime, sessionTitle } from "@/sessions/sessionModel";
import { openTranscript, useStore } from "@/store/store";
import { buildTranscript } from "@/transcript/transcriptModel";
import { Dialog } from "@/ui/Dialog";
import { IconClose } from "@/ui/icons";
import { agentName } from "@/ui/NewSessionScreen";
import { TranscriptList } from "@/ui/TranscriptList";
import { need } from "./activityModel";
import { showsConversation, type Mood } from "./agentCardModel";
import { chibiFor } from "./chibis";
import { InventoryGrid } from "./InventoryGrid";
import type { Bag, Collectible } from "./inventoryModel";
import { canvas } from "./paint";

const MOOD_LABEL: Record<Mood, MessageKey> = { needsYou: "statusNeedsYou", working: "statusWorking", idle: "agentResting", asleep: "agentIdle", resting: "agentResting" };
const MOOD_DOT: Record<Mood, string> = { needsYou: "needs-you", working: "working", idle: "online", asleep: "online", resting: "offline" };

function Portrait({ harness }: { harness: string }) {
    const src = useMemo(() => {
        const chibi = chibiFor(harness);
        const frame = chibi.frame("idle", 0);
        const w = Math.max(...frame.map((r) => r.length));
        const { c, g } = canvas(w, frame.length);
        frame.forEach((row, y) =>
            [...row].forEach((ch, x) => {
                const ink = chibi.palette[ch];
                if (typeof ink !== "string") return;
                g.fillStyle = ink;
                g.fillRect(x, y, 1, 1);
            }),
        );
        return c.toDataURL();
    }, [harness]);
    return <img className="agent-portrait" src={src} alt="" />;
}

/** How refreshed, full and rested an agent is: the bars empty as it gets thirsty, hungry or tired. */
function Needs({ agentId }: { agentId: string }) {
    const now = Date.now();
    return (
        <div className="agent-needs">
            {(["thirst", "hunger", "fatigue"] as const).map((kind) => (
                <label key={kind}>
                    <span>{t(kind === "hunger" ? "agentFood" : kind === "thirst" ? "agentDrink" : "agentEnergy")}</span>
                    <meter min={0} max={1} low={0.25} high={0.6} optimum={1} value={1 - need(kind, agentId, now)} />
                </label>
            ))}
        </div>
    );
}

type Props = { agentId: string; sessionId: string | null; harness: string; mood: Mood; phone: boolean; bag?: Bag; onToggleItem: (item: Collectible) => void; onClose: () => void };

export function AgentPanel({ agentId, sessionId, harness, mood, phone, bag, onToggleItem, onClose }: Props) {
    const row = useStore((s) => sessionId ? s.sessions[sessionId] : undefined);
    const messages = useStore((s) => sessionId ? s.transcripts[sessionId]?.messages : undefined);
    const meta = useMemo(() => parseMetadata(row?.metadata), [row?.metadata]);
    const chat = !!sessionId && showsConversation(mood, phone);
    useEffect(() => {
        if (chat && sessionId) void openTranscript(sessionId).catch(() => undefined);
    }, [chat, sessionId]);
    const items = useMemo(() => buildTranscript(messages ?? []).items.slice(-40), [messages]);
    const end = useRef<HTMLDivElement>(null);
    useEffect(() => {
        // braces: newer browsers return a promise here, which React would take for a cleanup
        end.current?.scrollIntoView?.({ block: "end" });
    }, [items]);

    const title = sessionId ? sessionTitle(meta) || sessionId.slice(0, 8) : null;
    const name = agentName(harness);
    const status = (
        <span className="agent-mood">
            <span className="dot" data-status={MOOD_DOT[mood]} />
            {t(MOOD_LABEL[mood])}
        </span>
    );
    const open = sessionId && (
        <Link to={`/s/${sessionId}`} className="btn btn-primary" data-testid="agent-open">
            {t("agentOpen")}
        </Link>
    );
    const inventory = bag && <InventoryGrid bag={bag} onToggle={onToggleItem} />;
    const card = (
        <div className="agent-card" data-testid="agent-card">
            <Portrait harness={harness} />
            <strong className="agent-name">{name}</strong>
            {status}
            {(mood === "idle" || mood === "asleep" || mood === "resting") && <Needs agentId={agentId} />}
            {title && <p className="agent-task">{title}</p>}
            {inventory}
            <dl>
                {meta.host && (
                    <>
                        <dt>{t("agentMachine")}</dt>
                        <dd>{meta.host}</dd>
                    </>
                )}
                {meta.path && (
                    <>
                        <dt>{t("agentFolder")}</dt>
                        <dd>{displayPath(meta)}</dd>
                    </>
                )}
                {row && (
                    <>
                        <dt>{t("agentLastActive")}</dt>
                        <dd>{relativeTime(activityAt(row), Date.now(), locale)}</dd>
                    </>
                )}
            </dl>
            {open}
        </div>
    );

    if (phone)
        return (
            <Dialog title={name} onClose={onClose} testId="agent-popup" closeButton>
                {card}
            </Dialog>
        );
    return (
        <aside className="side-panel office-desk-panel office-agent-panel" data-testid="agent-panel" onPointerDown={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
            <div className="panel-head">
                <h2 className="panel-title">
                    <span>{chat ? title : name}</span>
                </h2>
                <button type="button" className="icon-btn" aria-label={t("close")} title={t("close")} onClick={onClose} data-testid="agent-close">
                    <IconClose size={16} />
                </button>
            </div>
            {chat ? (
                <>
                    <div className="panel-body agent-chat">
                        <div className="transcript">
                            <TranscriptList items={items} home={meta.homeDir} />
                        </div>
                        <div ref={end} />
                    </div>
                    {inventory}
                    <div className="agent-chat-foot">
                        {status}
                        {open}
                    </div>
                </>
            ) : (
                <div className="panel-body">{card}</div>
            )}
        </aside>
    );
}
