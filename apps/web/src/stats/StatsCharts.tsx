import { useCallback, useLayoutEffect, useMemo, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";

import type { HeatCell } from "@/api/usage";
import { locale, t, type MessageKey } from "@/i18n";
import { agentName } from "@/ui/NewSessionScreen";
import {
    AGENT_GROUPS, barAt, formatAxisDate, formatCount, formatHour, formatPointDate, formatTokens, formatUsd, formatUsdTick, HEAT_LEVELS, heatRows, labelIndexes, niceTicks, stackSegments, tipLeft,
    TOKEN_KINDS, weekdayName, type AgentGroup, type BucketUnit, type Point, type TokenKind,
} from "./statsModel";

const KIND_LABEL: Record<TokenKind, MessageKey> = { output: "statsOutput", input: "statsInput", cacheWrite: "statsCacheWrite", cacheRead: "statsCacheRead", other: "statsOther" };
export const kindLabel = (k: TokenKind) => t(KIND_LABEL[k]);
export const groupLabel = (g: AgentGroup) => (g === "other" ? t("statsOther") : agentName(g));
export const agentColor = (g: AgentGroup) => `var(--agent-${g})`;
export const kindColor = (k: TokenKind) => `var(--kind-${k})`;

/** The element's width, kept up to date. The callback ref re-measures when the element is replaced. */
function useWidth(): [(el: HTMLElement | null) => void, number] {
    const [el, setEl] = useState<HTMLElement | null>(null);
    const [width, setWidth] = useState(0);
    useLayoutEffect(() => {
        if (!el) return;
        const measure = () => setWidth(el.clientWidth);
        measure();
        if (typeof ResizeObserver === "undefined") return;
        const ro = new ResizeObserver(measure);
        ro.observe(el);
        return () => ro.disconnect();
    }, [el]);
    return [setEl, width];
}

const TIP_WIDTH = 236;

function Tip({ x, top, width, children }: { x: number; top: number; width: number; children: ReactNode }) {
    // on a phone it leaves part of the chart in view
    const tip = Math.min(TIP_WIDTH, Math.max(200, width * 0.55));
    return (
        <div className="stats-tip" role="status" style={{ width: tip, transform: `translate(${Math.round(tipLeft(x, tip, width))}px, ${Math.round(top)}px)` }}>
            {children}
        </div>
    );
}

function TipRow({ color, label, value }: { color?: string; label: string; value: string }) {
    return (
        <div className="stats-tip-row">
            {color && <i style={{ background: color }} />}
            <span>{label}</span>
            <b>{value}</b>
        </div>
    );
}

export function Legend({ items }: { items: readonly { key: string; label: string; color: string }[] }) {
    return (
        <ul className="stats-legend">
            {items.map((i) => (
                <li key={i.key}>
                    <i style={{ background: i.color }} />
                    {i.label}
                </li>
            ))}
        </ul>
    );
}

export type Measure = "usd" | "tokens";

const PLOT = 220;
const AXIS_X = 26;
const PAD_TOP = 8;

/** A bar segment: square at the bottom, rounded on top when it is the bar's end. */
function barPath(x: number, y: number, w: number, h: number, round: boolean) {
    const r = round ? Math.min(4, w / 2, h) : 0;
    return `M${x} ${y + h}V${y + r}q0 ${-r} ${r} ${-r}h${w - 2 * r}q${r} 0 ${r} ${r}V${y + h}z`;
}

/** Stacked bars over time. USD splits by agent; tokens split by type, since the API has no tokens per agent and day. */
export function Timeline({ points, unit, measure }: { points: readonly Point[]; unit: BucketUnit; measure: Measure }) {
    const [ref, width] = useWidth();
    const [active, setActive] = useState<number | null>(null);
    const usd = measure === "usd";

    const series = useMemo(
        () =>
            usd
                ? AGENT_GROUPS.map((g) => ({ key: g as string, label: groupLabel(g), color: agentColor(g), of: (p: Point) => p.agents[g] }))
                : TOKEN_KINDS.map((k) => ({ key: k as string, label: kindLabel(k), color: kindColor(k), of: (p: Point) => p.kinds[k] })),
        [usd],
    ).filter((s) => points.some((p) => s.of(p) > 0));

    const sums = points.map((p) => series.reduce((n, s) => n + Math.max(0, s.of(p)), 0));
    const ticks = niceTicks(Math.max(0, ...sums));
    const max = ticks[ticks.length - 1]!;
    const format = (n: number) => (usd ? formatUsd(n, locale) : formatTokens(n, locale));
    const tick = (n: number) => (usd ? formatUsdTick(n, locale) : formatTokens(n, locale));

    const left = Math.max(...ticks.map((n) => tick(n).length)) * 6.6 + 12;
    const plot = Math.max(0, width - left);
    const band = points.length ? plot / points.length : 0;
    const bar = Math.min(24, band * 0.74);
    const labels = labelIndexes(points.length, Math.floor(plot / 76));
    const y = (n: number) => PAD_TOP + (max > 0 ? PLOT - (n / max) * PLOT : PLOT);
    // the range can shrink while a bar is active
    const at = active !== null && active < points.length ? active : null;
    const point = at === null ? null : points[at]!;

    const move = (e: PointerEvent<SVGSVGElement>) => setActive(barAt(e.clientX - e.currentTarget.getBoundingClientRect().left - left, plot, points.length));
    const key = (e: KeyboardEvent) => {
        const last = points.length - 1;
        const from = at ?? last + 1;
        const next = { ArrowLeft: Math.max(0, from - 1), ArrowRight: Math.min(last, from + 1), Home: 0, End: last }[e.key];
        if (e.key === "Escape") setActive(null);
        else if (next !== undefined) {
            e.preventDefault();
            setActive(next);
        }
    };

    return (
        <>
            <Legend items={series} />
            <div className="stats-plot" ref={ref}>
                {width > 0 && (
                    <svg
                        width={width}
                        height={PAD_TOP + PLOT + AXIS_X}
                        role="img"
                        aria-label={`${t("statsOverTime")}, ${usd ? t("statsApiValue") : t("statsTokens")}`}
                        tabIndex={0}
                        onPointerMove={move}
                        onPointerDown={move}
                        onPointerLeave={(e) => e.pointerType === "mouse" && setActive(null)}
                        onKeyDown={key}
                        onBlur={() => setActive(null)}
                        data-active={at !== null || undefined}
                        data-testid="stats-timeline"
                    >
                        {ticks.map((n) => (
                            <g key={n} className={n === 0 ? "stats-axis" : "stats-grid"}>
                                <line x1={left} x2={width} y1={Math.round(y(n)) + 0.5} y2={Math.round(y(n)) + 0.5} />
                                <text x={left - 10} y={y(n)} dy="0.32em" textAnchor="end">
                                    {tick(n)}
                                </text>
                            </g>
                        ))}
                        {at !== null && <rect className="stats-cursor" x={left + at * band} y={PAD_TOP} width={band} height={PLOT} rx={Math.min(4, band / 2)} />}
                        {points.map((p, i) => {
                            const segments = stackSegments(series.map((s) => s.of(p)), max, PLOT, Math.min(2, bar / 4));
                            return (
                                <g key={p.start} className="stats-bar" data-on={i === at || undefined}>
                                    {segments.map((s, n) => (
                                        <path key={series[s.index]!.key} d={barPath(left + i * band + (band - bar) / 2, PAD_TOP + s.y, bar, s.height, n === segments.length - 1)} fill={series[s.index]!.color} />
                                    ))}
                                </g>
                            );
                        })}
                        {labels.map((i) => {
                            const x = left + (i + 0.5) * band;
                            // the newest label would run past the card on dense charts
                            const end = x > width - 24;
                            return (
                                <text key={i} className="stats-date" x={end ? width : x} y={PAD_TOP + PLOT + 19} textAnchor={end ? "end" : "middle"} data-on={i === at || undefined}>
                                    {formatAxisDate(points[i]!.start, unit, points.length, locale)}
                                </text>
                            );
                        })}
                    </svg>
                )}
                {point && at !== null && (
                    <Tip x={left + (at + 0.5) * band} top={PAD_TOP} width={width}>
                        <div className="stats-tip-date">{formatPointDate(point, locale)}</div>
                        <div className="stats-tip-lead">
                            <strong>{formatUsd(point.usd, locale)}</strong>
                            <span>
                                {formatTokens(point.tokens, locale)} {t("statsTokens")}
                            </span>
                        </div>
                        {AGENT_GROUPS.filter((g) => point.agents[g] > 0).map((g) => (
                            <TipRow key={g} color={agentColor(g)} label={groupLabel(g)} value={formatUsd(point.agents[g], locale)} />
                        ))}
                        {!usd && (
                            <div className="stats-tip-group">
                                {TOKEN_KINDS.filter((k) => point.kinds[k] > 0).map((k) => (
                                    <TipRow key={k} color={kindColor(k)} label={kindLabel(k)} value={formatTokens(point.kinds[k], locale)} />
                                ))}
                            </div>
                        )}
                        <div className="stats-tip-group">
                            <TipRow label={t("statsSavings")} value={formatUsd(point.savings, locale)} />
                            <TipRow label={t("statsTurns")} value={formatCount(point.turns, locale)} />
                        </div>
                    </Tip>
                )}
            </div>
            <table className="stats-sr">
                <caption>{t("statsOverTime")}</caption>
                <thead>
                    <tr>
                        <td />
                        {series.map((s) => (
                            <th key={s.key} scope="col">
                                {s.label}
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    {points.map((p) => (
                        <tr key={p.start}>
                            <th scope="row">{formatPointDate(p, locale)}</th>
                            {series.map((s) => (
                                <td key={s.key}>{format(s.of(p))}</td>
                            ))}
                        </tr>
                    ))}
                </tbody>
            </table>
        </>
    );
}

type Spot = { row: number; hour: number; x: number; top: number };

/** Weekday by hour, darker for more turns. */
export function Heatmap({ heatmap }: { heatmap: readonly (readonly HeatCell[])[] }) {
    const rows = useMemo(() => heatRows(heatmap), [heatmap]);
    const [ref, width] = useWidth();
    const [spot, setSpot] = useState<Spot | null>(null);

    const point = useCallback((cell: Element | null | undefined) => {
        const box = cell?.closest(".stats-heat")?.getBoundingClientRect();
        if (!cell || !box) return setSpot(null);
        const r = cell.getBoundingClientRect();
        const row = Number(cell.getAttribute("data-row"));
        // above the cell in the lower half, below it in the upper half
        setSpot({ row, hour: Number(cell.getAttribute("data-hour")), x: r.left + r.width / 2 - box.left, top: row > 3 ? r.top - box.top - 112 : r.bottom - box.top + 8 });
    }, []);
    const hover = (e: PointerEvent) => {
        const cell = (e.target as Element).closest("[data-hour]");
        // crossing the gap between two cells keeps the last one
        if (cell) point(cell);
    };
    const key = (e: KeyboardEvent<HTMLElement>) => {
        if (e.key === "Escape") return setSpot(null);
        const step = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[e.key];
        if (!step) return;
        e.preventDefault();
        const row = spot ? Math.min(6, Math.max(0, spot.row + step[0]!)) : 0;
        const hour = spot ? Math.min(23, Math.max(0, spot.hour + step[1]!)) : 0;
        point(e.currentTarget.querySelector(`[data-row="${row}"][data-hour="${hour}"]`));
    };
    const active = spot && rows[spot.row]!.cells[spot.hour]!;

    return (
        <div className="stats-heat" ref={ref}>
            <table
                tabIndex={0}
                aria-label={t("statsHeatmap")}
                onPointerMove={hover}
                onPointerDown={hover}
                onPointerLeave={(e) => e.pointerType === "mouse" && setSpot(null)}
                onKeyDown={key}
                onBlur={() => setSpot(null)}
                data-testid="stats-heatmap"
            >
                <thead>
                    <tr>
                        <td />
                        {rows[0]!.cells.map((_, hour) => (
                            <th key={hour} scope="col" data-major={hour % 6 === 0 || undefined} data-minor={(hour % 3 === 0 && hour % 6 !== 0) || undefined}>
                                <span>{formatHour(hour)}</span>
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    {rows.map(({ day, cells }, row) => (
                        <tr key={day}>
                            <th scope="row" aria-label={weekdayName(day, locale, "long")}>
                                {weekdayName(day, locale, "short")}
                            </th>
                            {cells.map((c, hour) => (
                                <td key={hour} data-row={row} data-hour={hour} data-on={(spot?.row === row && spot.hour === hour) || undefined}>
                                    <i data-level={c.level} />
                                    <span className="stats-sr">{`${formatCount(c.turns, locale)} ${t("statsTurns")}, ${formatTokens(c.tokens, locale)} ${t("statsTokens")}`}</span>
                                </td>
                            ))}
                        </tr>
                    ))}
                </tbody>
            </table>
            {spot && active && (
                <Tip x={spot.x} top={spot.top} width={width}>
                    <div className="stats-tip-date">{`${weekdayName(rows[spot.row]!.day, locale, "long")}, ${formatHour(spot.hour)}:00–${formatHour(spot.hour)}:59 UTC`}</div>
                    <TipRow label={t("statsTurns")} value={formatCount(active.turns, locale)} />
                    <TipRow label={t("statsTokens")} value={formatTokens(active.tokens, locale)} />
                </Tip>
            )}
        </div>
    );
}

export function HeatLegend() {
    return (
        <div className="stats-heat-legend" aria-hidden>
            {t("statsLess")}
            {Array.from({ length: HEAT_LEVELS + 1 }, (_, level) => (
                <i key={level} data-level={level} />
            ))}
            {t("statsMore")}
        </div>
    );
}

/** One whole split into colored parts. `labels` prints the share inside parts wide enough to hold it. */
export function SplitBar({ parts, tall, label }: { parts: readonly { key: string; label: string; color: string; share: number; text: string; ink?: string }[]; tall?: boolean; label: string }) {
    return (
        <div className="stats-split" data-tall={tall || undefined} role="img" aria-label={`${label}: ${parts.map((p) => `${p.label} ${p.text}`).join(", ")}`}>
            {parts.map((p) => (
                <span key={p.key} title={`${p.label} · ${p.text}`} style={{ flexGrow: p.share, background: p.color, color: p.ink } as CSSProperties}>
                    {tall && p.share > 0.14 && p.text}
                </span>
            ))}
        </div>
    );
}
