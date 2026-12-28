// What a clicked agent shows: its conversation while it is busy, else its ID card; with either, its inventory. A card floating over the room on desktop, a popup on a phone.

import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router";

import { locale, t, type MessageKey } from "@/i18n";
import { activityAt, displayPath, parseMetadata, relativeTime, sessionTitle } from "@/sessions/sessionModel";
import { openTranscript, useStore } from "@/store/store";
import { buildTranscript } from "@/transcript/transcriptModel";
import { Dialog } from "@/ui/Dialog";
import { IconClose, IconRotate } from "@/ui/icons";
import { agentName } from "@/ui/NewSessionScreen";
import { TranscriptList } from "@/ui/TranscriptList";
import { accessoryPixels, drawAccessory, seenHead } from "./accessoryArt";
import { ACCESSORY_EMOJI, ACCESSORY_LABEL, type Accessory, type Worn } from "./accessoryModel";
import { need } from "./activityModel";
import { showsConversation, type Mood } from "./agentCardModel";
import { WAIFU_SPRITES, chibiFor } from "./chibis";
import { waifuFamily } from "./waifuModel";
import { InventoryGrid } from "./InventoryGrid";
import type { Bag, Collectible } from "./inventoryModel";
import { chibiSpriteMap, Painter } from "./paint";
import { stayText, type Stay } from "./stayModel";

const MOOD_LABEL: Record<Mood, MessageKey> = { needsYou: "statusNeedsYou", working: "statusWorking", idle: "agentResting", asleep: "agentIdle", resting: "agentResting" };
const MOOD_DOT: Record<Mood, string> = { needsYou: "needs-you", working: "working", idle: "online", asleep: "online", resting: "offline" };

function Portrait({ look, accessory }: { look: string; accessory: Accessory | null }) {
    const src = useMemo(() => {
        const chibi = chibiFor(look);
        const frame = chibi.frame("idle", 0);
        const sp = chibiSpriteMap(chibi, "idle", 0);
        if (!accessory) return sp.img.toDataURL();
        // as much room around it as the accessory sticks out
        const px = accessoryPixels(accessory, seenHead(chibi, frame, "idle", "down"), 0);
        const side = Math.max(0, ...px.map((p) => Math.max(-p.x, p.x + 1 - sp.w)));
        const over = Math.max(0, ...px.map((p) => -p.y));
        const scale = sp.img.width / sp.w;
        const p = new Painter((sp.w + 2 * side) * scale, (sp.h + over) * scale).image(sp.img, side * scale, over * scale);
        p.g.scale(scale, scale);
        drawAccessory(p.g, px, side, over, false);
        return p.done().img.toDataURL();
    }, [look, accessory]);
    return <img className="agent-portrait" src={src} alt="" />;
}

/** What the agent rolled: a click takes it off or puts it back on, the button beside it rolls another. */
function AccessoryPill({ worn, onToggle, onReroll }: { worn: Worn; onToggle: () => void; onReroll: () => void }) {
    return (
        <div className="agent-accessory">
            <button type="button" className="accessory-pill" aria-pressed={!worn.off} title={t(worn.off ? "accessoryPutOn" : "accessoryTakeOff")} onClick={onToggle} data-testid="agent-accessory">
                <span aria-hidden>{ACCESSORY_EMOJI[worn.id]}</span>
                {t(ACCESSORY_LABEL[worn.id])}
            </button>
            <button type="button" className="icon-btn" aria-label={t("accessoryReroll")} title={t("accessoryReroll")} onClick={onReroll} data-testid="agent-accessory-reroll">
                <IconRotate size={14} />
            </button>
        </div>
    );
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

/** How long it is here for. Asks again a few times a second, so a countdown never skips a second. */
function StayLine({ stay }: { stay: () => Stay }) {
    const ask = useRef(stay);
    ask.current = stay;
    const [, tick] = useState("");
    useEffect(() => {
        const id = window.setInterval(() => tick(stayText(ask.current(), t)), 250);
        return () => window.clearInterval(id);
    }, []);
    const now = stay();
    return (
        <span className="agent-stay" data-stay={now.kind} data-testid="agent-stay">
            {stayText(now, t)}
        </span>
    );
}

type Props = { onFire: () => void; mythic?: boolean; agentId: string; sessionId: string | null; harness: string; look: string; mood: Mood; phone: boolean; bag?: Bag; accessory: Worn | null; stay: () => Stay; onToggleItem: (item: Collectible) => void; onToggleAccessory: () => void; onRerollAccessory: () => void; onClose: () => void };

export function AgentPanel({ onFire, mythic, agentId, sessionId, harness, look, mood, phone, bag, accessory, stay, onToggleItem, onToggleAccessory, onRerollAccessory, onClose }: Props) {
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
    const [confirming, setConfirming] = useState(false);
    const family = waifuFamily(look, agentId);
    const badge = mythic && <span className="agent-mythic">✨ {t("agentMythic")}</span>;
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
    const actions = (
        <div className="agent-actions">
            <button type="button" className="btn agent-fire" onClick={() => setConfirming(true)} data-testid="agent-fire">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M10 3H4v18h6M9 12h12m-5-5 5 5-5 5" />
                </svg>
                {t("agentFire")}
            </button>
            {open}
            {confirming && (
                <Dialog title={t("agentFireTitle").replace("{name}", name)} onClose={() => setConfirming(false)} testId="agent-fire-dialog">
                    <p>{t("agentFireBody")}</p>
                    <div className="dialog-actions">
                        <button type="button" className="btn" onClick={() => setConfirming(false)}>{t("cancel")}</button>
                        <button type="button" className="btn btn-danger" onClick={onFire}>{t("agentFire")}</button>
                    </div>
                </Dialog>
            )}
        </div>
    );
    const inventory = bag && <InventoryGrid bag={bag} onToggle={onToggleItem} />;
    const pill = accessory && <AccessoryPill worn={accessory} onToggle={onToggleAccessory} onReroll={onRerollAccessory} />;
    const card = (
        <div className="agent-card" data-testid="agent-card">
            <Portrait look={family && WAIFU_SPRITES[family] ? `waifu:${family}` : look} accessory={accessory && !accessory.off ? accessory.id : null} />
            <strong className="agent-name">{name}</strong>
            {badge}
            {status}
            <StayLine stay={stay} />
            {pill}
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
            {actions}
        </div>
    );

    if (phone)
        return (
            <Dialog title={name} onClose={onClose} testId="agent-popup" className="agent-popup" closeButton>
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
                    {pill}
                    {inventory}
                    <div className="agent-chat-foot">
                        <div className="agent-foot-status">
                            {badge}
                            {status}
                            <StayLine stay={stay} />
                        </div>
                        {actions}
                    </div>
                </>
            ) : (
                <div className="panel-body">{card}</div>
            )}
        </aside>
    );
}
