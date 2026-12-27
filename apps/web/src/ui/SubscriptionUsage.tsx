import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

import { locale, t } from "@/i18n";
import { meterPace, tileNames, tilePace, windowLabel, type Pace, type PlanMeter, type SubscriptionTile } from "@/sessions/usageModel";
import { loadSubscriptions, useStore } from "@/store/store";
import { AgentMark, agentMarkId } from "./AgentMark";

const REFRESH_MS = 5 * 60_000;
const HARNESS: Record<string, string> = { claude: "Claude", codex: "Codex", agy: "Antigravity", antigravity: "Antigravity", gemini: "Gemini" };
const harnessName = (agent: string) => HARNESS[agent] ?? (agent ? agent[0]!.toUpperCase() + agent.slice(1) : "");
const PACE_TEXT = { over: "usagePaceOver", on: "usagePaceOn", under: "usagePaceUnder" } as const;

const used = (m: PlanMeter) => Math.max(0, Math.min(100, 100 - m.remainingPct));

/** Ring radii inside the 40px tile: the shortest window outside, the next one inside it. */
const RADII = [15.5, 11.5];

function Rings({ tile, now }: { tile: SubscriptionTile; now: number }) {
    return (
        <svg className="usage-tile-rings" width="40" height="40" viewBox="0 0 40 40" aria-hidden>
            {tile.rings.map((m, i) => {
                const r = RADII[i]!;
                const c = 2 * Math.PI * r;
                return (
                    <g key={m.id} data-pace={meterPace(m, now).pace}>
                        <circle cx="20" cy="20" r={r} className="usage-ring-track" />
                        <circle cx="20" cy="20" r={r} className="usage-ring-fill" strokeDasharray={c} strokeDashoffset={c * (1 - used(m) / 100)} transform="rotate(-90 20 20)" />
                    </g>
                );
            })}
        </svg>
    );
}

/** Only one subscription: a line with a bar per limit instead of a tile. */
function Bars({ tile, now }: { tile: SubscriptionTile; now: number }) {
    return (
        <span className="usage-bars">
            {tile.rings.map((m) => {
                const { pace, allowedPct } = meterPace(m, now);
                return (
                    <span key={m.id} className="usage-bar-row" data-pace={pace}>
                        <span className="usage-bar-name">{windowLabel(m)}</span>
                        <span className="usage-bar">
                            <span className="usage-bar-fill" style={{ width: `${used(m)}%` }} />
                            {allowedPct !== null && allowedPct < 100 && <span className="usage-bar-allow" style={{ left: `${allowedPct}%` }} />}
                        </span>
                    </span>
                );
            })}
        </span>
    );
}

const resetText = (at: number | null) => (at ? ` · ${t("resets")} ${new Date(at).toLocaleString(locale, { weekday: "short", hour: "numeric", minute: "2-digit" })}` : "");

function Tip({ tile, name, now, top, left, side }: { tile: SubscriptionTile; name: string; now: number; top: number; left: number; side: "above" | "right" | "below" }) {
    return createPortal(
        <div className="rail-tip usage-tip" data-side={side} role="tooltip" style={side === "below" ? { top } : { top, left }}>
            <strong>{name}</strong>
            {tile.meters.map((m) => {
                const pace: Pace = meterPace(m, now).pace;
                return (
                    <span key={m.id} className="usage-tip-row" data-pace={pace}>
                        <span>
                            {m.label}: {Math.round(used(m))}% {t("used")}
                            {resetText(m.resetAt)}
                        </span>
                        <em>{t(PACE_TEXT[pace])}</em>
                    </span>
                );
            })}
        </div>,
        document.body,
    );
}

/**
 * The usage wells, in the sidebar foot or (phone) beside the logo: one per subscription, its harness mark circled by its limits (shortest
 * window outside), each colored by pace. A single subscription gets a line of bars instead. Not clickable:
 * hovering (or focusing, tapping) shows every limit, how much is used, the reset time and the pace.
 */
export function SubscriptionUsage({ collapsed = false, place = "foot" }: { collapsed?: boolean; place?: "foot" | "head" }) {
    const tiles = useStore((s) => s.subscriptions);
    const [now, setNow] = useState(() => Date.now());
    const [tip, setTip] = useState<{ id: string; top: number; left: number } | null>(null);

    useEffect(() => {
        const refresh = () => {
            setNow(Date.now());
            void loadSubscriptions();
        };
        refresh();
        const timer = setInterval(refresh, REFRESH_MS);
        const clock = setInterval(() => setNow(Date.now()), 60_000);
        const onFocus = () => document.visibilityState === "visible" && refresh();
        document.addEventListener("visibilitychange", onFocus);
        return () => {
            clearInterval(timer);
            clearInterval(clock);
            document.removeEventListener("visibilitychange", onFocus);
        };
    }, []);

    if (!tiles?.length) return <span className="usage-wells" />;
    const line = tiles.length === 1 && !collapsed;
    const side = place === "head" ? "below" : collapsed ? "right" : "above";
    const show = (id: string, el: HTMLElement) => {
        const box = el.getBoundingClientRect();
        if (side === "below") return setTip({ id, top: box.bottom + 8, left: box.left });
        setTip(side === "right" ? { id, top: box.top + box.height / 2, left: box.right + 12 } : { id, top: box.top - 8, left: box.left });
    };
    const tipped = tip && tiles.find((x) => x.id === tip.id);
    const names = tileNames(tiles, harnessName);

    return (
        <div className="usage-wells" role="group" aria-label={t("usageLimits")} data-testid="usage-wells">
            {tiles.map((tile) => (
                <span
                    key={tile.id}
                    className={line ? "usage-well usage-line" : "usage-well"}
                    tabIndex={0}
                    aria-label={`${names[tile.id]}: ${tile.rings.map((m) => `${m.label} ${Math.round(used(m))}% ${t("used")}`).join(", ")}`}
                    data-testid={`usage-${tile.id}`}
                    data-pace={tilePace(tile, now) ?? undefined}
                    onMouseEnter={(e) => show(tile.id, e.currentTarget)}
                    onMouseLeave={() => setTip(null)}
                    onFocus={(e) => show(tile.id, e.currentTarget)}
                    onBlur={() => setTip(null)}
                >
                    {line ? (
                        <>
                            <AgentMark agent={agentMarkId(tile.agent)} size={16} className="usage-line-mark" />
                            <Bars tile={tile} now={now} />
                        </>
                    ) : (
                        <>
                            <Rings tile={tile} now={now} />
                            <AgentMark agent={agentMarkId(tile.agent)} size={tile.rings.length > 1 ? 12 : 14} className="usage-tile-mark" />
                        </>
                    )}
                </span>
            ))}
            {tipped && <Tip tile={tipped} name={names[tipped.id] ?? ""} now={now} top={tip.top} left={tip.left} side={side} />}
        </div>
    );
}
