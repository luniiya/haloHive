import { useEffect, useState, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router";

import { usageApi, type StatsRange, type UsageModel, type UsageSession, type UsageStats } from "@/api/usage";
import { locale, t } from "@/i18n";
import { parseMetadata, relativeTime, sessionTitle } from "@/sessions/sessionModel";
import { useStore } from "@/store/store";
import { AgentMark, agentMarkId } from "@/ui/AgentMark";
import { PHONE, useMediaQuery } from "@/ui/useMediaQuery";
import { InboxLink } from "@/ui/InboxLink";
import { IconBack } from "@/ui/icons";
import { PillIndicator } from "@/ui/PillIndicator";
import { agentColor, groupLabel, HeatLegend, Heatmap, kindColor, kindLabel, Legend, SplitBar, Timeline, type Measure } from "./StatsCharts";
import {
    AGENT_GROUPS, agentGroup, agentTotals, cacheHitRate, formatCount, formatPercent, formatTokens, formatUsd, modelBars, parseRange, rangeDays, shares, STATS_RANGES, timeline, TOKEN_KINDS, tokenKinds,
} from "./statsModel";

type Loaded = { range: StatsRange; stats: UsageStats; at: number };

/** Statistics: what the account's agents used, priced at public API rates. */
export function StatsScreen() {
    const phone = useMediaQuery(PHONE);
    const [params, setParams] = useSearchParams();
    const range = parseRange(params.get("range"));
    const [loaded, setLoaded] = useState<Loaded | null>(null);
    const [failed, setFailed] = useState(false);
    const [attempt, setAttempt] = useState(0);

    useEffect(() => {
        let current = true;
        setFailed(false);
        usageApi.stats(range).then(
            (stats) => current && setLoaded({ range, stats, at: Date.now() }),
            () => current && setFailed(true),
        );
        return () => {
            current = false;
        };
    }, [range, attempt]);

    const totals = loaded?.stats.totals;
    return (
        <>
            <header className="session-head mobile-only">
                <Link to="/settings" className="icon-btn" aria-label={t("back")}>
                    <IconBack />
                </Link>
                {phone && <InboxLink />}
            </header>
            <div className="page stats-page" data-testid="stats-page">
                <div className="column">
                    <div className="stats-top">
                        <h1>{t("statsTitle")}</h1>
                        <div className="pill-tabs stats-pills" role="group" aria-label={t("statsRange")}>
                            {STATS_RANGES.map((r) => (
                                <button key={r} className="pill-tab" aria-pressed={r === range} onClick={() => setParams({ range: r }, { replace: true })} data-testid={`stats-range-${r}`}>
                                    {r === "all" ? t("statsAll") : t("statsDays").replace("{n}", String(rangeDays(r)))}
                                </button>
                            ))}
                            <PillIndicator />
                        </div>
                        {totals && (totals.estimated || totals.unpricedTokens > 0) && (
                            <p className="stats-note" data-testid="stats-estimated">
                                {t("statsEstimated")}
                                {totals.unpricedTokens > 0 && ` · ${t("statsUnpriced").replace("{n}", formatTokens(totals.unpricedTokens, locale))}`}
                            </p>
                        )}
                    </div>
                    {failed ? (
                        <div className="stats-state" role="alert">
                            <span className="error">{t("errGeneric")}</span>
                            <button className="btn btn-small" onClick={() => setAttempt((n) => n + 1)}>
                                {t("retry")}
                            </button>
                        </div>
                    ) : !loaded ? (
                        <div className="stats-state" role="status">
                            {t("loading")}
                        </div>
                    ) : (
                        // the last range stays up, dimmed, until the next one arrives
                        <div className="stats-body" aria-busy={loaded.range !== range}>
                            <StatsBody {...loaded} />
                        </div>
                    )}
                </div>
            </div>
        </>
    );
}

export function StatsBody({ stats, range, at }: Loaded) {
    const { totals } = stats;
    const [measure, setMeasure] = useState<Measure>("usd");
    if (totals.turnCount === 0 && totals.totalTokens === 0)
        return (
            <div className="stats-state" data-testid="stats-empty">
                <strong>{t("statsEmpty")}</strong>
                {t("statsEmptyHint")}
            </div>
        );

    const { unit, points } = timeline(stats.dailySeries, range, at);
    const hit = cacheHitRate(totals);
    const kinds = shares(TOKEN_KINDS, tokenKinds(totals)).map((k) => ({
        ...k, label: kindLabel(k.key), color: kindColor(k.key), ink: `var(--kind-${k.key}-ink)`, text: formatPercent(k.share, locale),
    }));
    const agents = shares(AGENT_GROUPS, agentTotals(stats.byAgent)).map((a) => ({ ...a, label: groupLabel(a.key), color: agentColor(a.key), text: formatPercent(a.share, locale) }));

    return (
        <>
            <section className="stats-kpis">
                <Kpi label={t("statsSpend")} value={formatUsd(totals.apiEquivalentUsd, locale)} testId="stats-spend" star>
                    {t("statsSpendHint")}
                </Kpi>
                <Kpi label={t("statsSavings")} value={formatUsd(totals.cacheSavingsUsd, locale)} testId="stats-savings">
                    {hit !== null && t("statsHitRate").replace("{p}", formatPercent(hit, locale))}
                </Kpi>
                <Kpi label={t("statsTotalTokens")} value={formatTokens(totals.totalTokens, locale)} testId="stats-tokens">
                    <SplitBar parts={kinds} label={t("statsComposition")} />
                    <Legend items={kinds} />
                </Kpi>
                <div className="stats-card stats-kpi" data-testid="stats-activity">
                    <h2>{t("statsActivity")}</h2>
                    <dl className="stats-pair">
                        <div>
                            <dd>{formatCount(totals.sessionCount, locale)}</dd>
                            <dt>{t("sessions")}</dt>
                        </div>
                        <div>
                            <dd>{formatCount(totals.turnCount, locale)}</dd>
                            <dt>{t("statsTurns")}</dt>
                        </div>
                    </dl>
                </div>
            </section>

            <Card
                title={t("statsOverTime")}
                aside={
                    <div className="pill-tabs stats-pills stats-pills-small" role="group" aria-label={t("statsOverTime")}>
                        {(["usd", "tokens"] as const).map((m) => (
                            <button key={m} className="pill-tab" aria-pressed={m === measure} onClick={() => setMeasure(m)} data-testid={`stats-measure-${m}`}>
                                {t(m === "usd" ? "statsApiValue" : "statsTokens")}
                            </button>
                        ))}
                        <PillIndicator />
                    </div>
                }
            >
                <Timeline points={points} unit={unit} measure={measure} />
            </Card>

            <div className="stats-columns">
                <Card title={t("statsByModel")}>
                    {agents.length > 0 && (
                        <div className="stats-agents">
                            <SplitBar parts={agents} label={t("statsByModel")} />
                            <ul>
                                {agents.map((a) => (
                                    <li key={a.key}>
                                        <i style={{ background: a.color }} />
                                        {a.label}
                                        <b>{a.text}</b>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}
                    <ModelList models={stats.byModel} />
                </Card>
                <Card title={t("statsComposition")} className="stats-composition">
                    {hit !== null && (
                        <p className="stats-callout" data-testid="stats-hit-rate">
                            <strong>{formatPercent(hit, locale)}</strong>
                            <span>{t("statsHitHint")}</span>
                        </p>
                    )}
                    <SplitBar parts={kinds} label={t("statsComposition")} tall />
                    <table className="stats-table">
                        <tbody>
                            {kinds.map((k) => (
                                <tr key={k.key}>
                                    <th scope="row">
                                        <i style={{ background: k.color }} />
                                        {k.label}
                                    </th>
                                    <td>{k.text}</td>
                                    <td className="strong">{formatTokens(k.value, locale)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </Card>
            </div>

            <Card title={t("statsHeatmap")} note={t("statsUtc")} aside={<HeatLegend />}>
                <Heatmap heatmap={stats.activityHeatmap} />
            </Card>

            {stats.topSessions.length > 0 && (
                <Card title={t("statsTopSessions")}>
                    <TopSessions sessions={stats.topSessions} now={at} />
                </Card>
            )}
        </>
    );
}

function Kpi({ label, value, star, testId, children }: { label: string; value: string; star?: boolean; testId: string; children?: ReactNode }) {
    return (
        <div className="stats-card stats-kpi" data-star={star || undefined} data-testid={testId}>
            <h2>{label}</h2>
            <strong>{value}</strong>
            <div className="stats-kpi-foot">{children}</div>
        </div>
    );
}

function Card({ title, note, aside, className = "", children }: { title: string; className?: string; note?: string; aside?: ReactNode; children: ReactNode }) {
    return (
        <section className={`stats-card ${className}`}>
            <header>
                <h2>
                    {title}
                    {note && <small>{note}</small>}
                </h2>
                {aside}
            </header>
            {children}
        </section>
    );
}

const modelName = (model: string) => (model === "unknown" ? t("statsUnknownModel") : model === "mixed" ? t("statsMixed") : model);

const MODELS_SHOWN = 5;

function ModelList({ models }: { models: readonly UsageModel[] }) {
    const [all, setAll] = useState(false);
    const rows = modelBars(models);
    return (
        <>
            <table className="stats-table stats-models" data-testid="stats-models">
                <thead>
                    <tr>
                        <th scope="col">{t("statsModel")}</th>
                        <th scope="col">{t("statsTurns")}</th>
                        <th scope="col">{t("statsTokens")}</th>
                        <th scope="col">{t("statsCost")}</th>
                    </tr>
                </thead>
                <tbody>
                    {(all ? rows : rows.slice(0, MODELS_SHOWN)).map((m) => {
                        const color = agentColor(agentGroup(m.agent));
                        return (
                            <tr key={`${m.agent}/${m.model}`}>
                                <th scope="row">
                                    <span className="stats-model">
                                        <span className="stats-mark" style={{ color }} title={m.agent}>
                                            <AgentMark agent={agentMarkId(m.agent)} size={15} />
                                        </span>
                                        <span className="name" title={m.model}>
                                            {modelName(m.model)}
                                        </span>
                                        {m.model === "unknown" && m.pricedAs !== m.model && <small>{t("statsPricedAs").replace("{model}", m.pricedAs)}</small>}
                                    </span>
                                    <span className="stats-model-bar" style={{ width: `${m.bar * 100}%`, background: color }} />
                                </th>
                                <td>{formatCount(m.turns, locale)}</td>
                                <td>{formatTokens(m.totalTokens, locale)}</td>
                                <td className="strong">{formatUsd(m.apiEquivalentUsd, locale)}</td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
            {rows.length > MODELS_SHOWN && (
                <button className="btn btn-small" onClick={() => setAll(!all)}>
                    {t(all ? "showLess" : "showMore")}
                </button>
            )}
        </>
    );
}

function TopSessions({ sessions, now }: { sessions: readonly UsageSession[]; now: number }) {
    // the server cannot read encrypted titles; this device may know them
    const known = useStore((s) => s.sessions);
    return (
        <ol className="stats-sessions" data-testid="stats-sessions">
            {sessions.map((s, i) => {
                const row = known[s.sessionId];
                const title = s.title || (row && sessionTitle(parseMetadata(row.metadata)));
                return (
                    <li key={s.sessionId}>
                        <Link to={`/s/${encodeURIComponent(s.sessionId)}`}>
                            <span className="rank">{i + 1}</span>
                            <span className="stats-mark" style={{ color: agentColor(agentGroup(s.agent)) }}>
                                <AgentMark agent={agentMarkId(s.agent)} size={17} />
                            </span>
                            <span className="title" data-untitled={!title || undefined}>
                                {title || t("statsUntitled")}
                            </span>
                            <span className="model-tag">{modelName(s.model)}</span>
                            <time dateTime={new Date(s.updatedAt).toISOString()}>{relativeTime(s.updatedAt, now, locale)}</time>
                            <span className="tokens">{formatTokens(s.totalTokens, locale)}</span>
                            <span className="usd">{formatUsd(s.apiEquivalentUsd, locale)}</span>
                        </Link>
                    </li>
                );
            })}
        </ol>
    );
}
