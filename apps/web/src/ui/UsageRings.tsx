import { useEffect, useMemo } from "react";

import { locale, t } from "@/i18n";
import { contextUsage, formatTokens, tightestMeter, usageRefs } from "@/sessions/usageModel";
import { loadPlanUsage, useStore } from "@/store/store";
import type { StoredMessage } from "@/api/sessions";

const R = 9;
const C = 2 * Math.PI * R;

/** A thin progress ring with the number inside. `pct` is how full it is (0-100). */
function Ring({ pct, value, label, warn, testId }: { pct: number; value: number; label: string; warn: boolean; testId: string }) {
    return (
        <span className="usage-ring" data-warn={warn} title={label} aria-label={label} role="img" data-testid={testId}>
            <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="12" cy="12" r={R} className="ring-track" />
                <circle
                    cx="12"
                    cy="12"
                    r={R}
                    className="ring-fill"
                    strokeDasharray={C}
                    strokeDashoffset={C * (1 - Math.max(0, Math.min(100, pct)) / 100)}
                    transform="rotate(-90 12 12)"
                />
            </svg>
            <span className="ring-num">{Math.round(value)}</span>
        </span>
    );
}

const resetText = (at: number | null) =>
    at ? ` · ${t("resets")} ${new Date(at).toLocaleString(locale, { weekday: "short", hour: "numeric", minute: "2-digit" })}` : "";

/** Context fill and the tightest plan limit, as in the old composer (e.g. "7" and "58"). */
export function UsageRings({ meta, messages }: { meta: Record<string, unknown>; messages: readonly StoredMessage[] }) {
    const ctx = useMemo(() => contextUsage(messages), [messages]);
    const refs = useMemo(() => usageRefs(meta), [meta]);
    const refKey = refs.ids.join(",");
    useEffect(() => {
        if (refs.ids.length) void loadPlanUsage(refs.ids, refs.updatedAt);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [refKey, refs.updatedAt]);
    const planUsage = useStore((s) => s.planUsage);
    const meters = useMemo(() => refs.ids.flatMap((id) => planUsage[id]?.meters ?? []), [refKey, planUsage]); // eslint-disable-line react-hooks/exhaustive-deps
    const tight = tightestMeter(meters);

    if (!ctx && !tight) return null;
    const planLabel = meters.map((m) => `${m.label}: ${Math.round(m.remainingPct)}% ${t("left")}${resetText(m.resetAt)}`).join("\n");

    return (
        <span className="usage-rings">
            {ctx && (
                <Ring
                    testId="ring-context"
                    pct={ctx.pct}
                    value={ctx.pct}
                    warn={ctx.pct >= 90}
                    label={`${t("contextUsed")}: ${Math.round(ctx.pct)}% (${formatTokens(ctx.used)} / ${formatTokens(ctx.window)})`}
                />
            )}
            {tight && <Ring testId="ring-plan" pct={100 - tight.remainingPct} value={tight.remainingPct} warn={tight.remainingPct <= 10} label={planLabel} />}
        </span>
    );
}
