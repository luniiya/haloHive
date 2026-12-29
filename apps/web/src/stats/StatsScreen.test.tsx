import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { UsageStats } from "@/api/usage";
import { StatsBody, StatsScreen } from "./StatsScreen";

const state = vi.hoisted(() => ({ sessions: {} as Record<string, unknown> }));
vi.mock("@/ui/useMediaQuery", () => ({ PHONE: "phone", useMediaQuery: () => true }));
vi.mock("@/store/store", () => ({ useStore: (select: (s: typeof state) => unknown) => select(state) }));
vi.mock("@/ui/NewSessionScreen", () => ({ agentName: (id: string) => id }));

const NOW = Date.parse("2026-03-18T12:00:00Z");
const metrics = { apiEquivalentUsd: 1234.5, cacheSavingsUsd: 300, totalTokens: 1_000_000, inputTokens: 50_000, outputTokens: 100_000, cacheReadTokens: 800_000, cacheWriteTokens: 50_000, estimated: true, unpricedTokens: 0 };
const zero = { ...metrics, apiEquivalentUsd: 0, cacheSavingsUsd: 0, totalTokens: 0, inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, estimated: false };
const heat = Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => ({ turns: 0, tokens: 0 })));
const session = { agent: "claude", model: "mixed", apiEquivalentUsd: 10, totalTokens: 10, updatedAt: NOW };
const stats: UsageStats = {
    totals: { ...metrics, sessionCount: 12, turnCount: 3456 },
    dailySeries: [{ ...metrics, date: "2026-03-18", turns: 3456, byAgent: { claude: 1234.5 } }],
    byModel: [{ ...metrics, model: "unknown", pricedAs: "claude-sonnet-4-6", agent: "claude", turns: 3456 }],
    byAgent: [{ ...metrics, agent: "claude", turns: 3456 }],
    topSessions: [{ ...session, sessionId: "a b", title: "Fix the build" }, { ...session, sessionId: "s2", title: null }],
    activityHeatmap: heat,
};
const render = (s: UsageStats) =>
    renderToStaticMarkup(
        <MemoryRouter>
            <StatsBody stats={s} range="7d" at={NOW} />
        </MemoryRouter>,
    );

beforeEach(() => {
    state.sessions = {};
});

it("keeps the entire Statistics back header mobile-only", () => {
    const html = renderToStaticMarkup(<MemoryRouter><StatsScreen /></MemoryRouter>);
    expect(html).toMatch(/<header class="session-head mobile-only"><a [^>]*href="\/settings"/);
    expect(html).toMatch(/data-testid="nav-inbox"[^>]*href="\/inbox".*<\/header>/);
    expect(html).toContain('</header><div class="page stats-page"');
});

describe("StatsBody", () => {
    it("shows the headline numbers", () => {
        const html = render(stats);
        for (const text of ["$1,234.50", "$300.00", "88.9% cache hit rate", "1M", "3,456"]) expect(html).toContain(text);
        expect(html).toContain("priced as claude-sonnet-4-6");
    });

    it("has a cell for every hour of the week", () => {
        expect(render(stats).split("data-hour=")).toHaveLength(7 * 24 + 1);
    });

    it("links sessions to their page and names untitled ones", () => {
        const html = render(stats);
        expect(html).toContain('href="/s/a%20b"');
        expect(html).toContain("Fix the build");
        expect(html).toContain("Untitled session");
        expect(html).toContain("Several models");
    });

    it("uses a title this device knows when the server has none", () => {
        state.sessions = { s2: { metadata: JSON.stringify({ name: "Private work", summary: { text: "Private work" } }) } };
        expect(render(stats)).toContain("Private work");
    });

    it("says so when nothing was used", () => {
        const html = render({ totals: { ...zero, sessionCount: 0, turnCount: 0 }, dailySeries: [], byModel: [], byAgent: [], topSessions: [], activityHeatmap: heat });
        expect(html).toContain("stats-empty");
        expect(html).not.toContain("stats-kpis");
    });

    it("draws token-only usage without prices", () => {
        const only = { ...zero, totalTokens: 500, unpricedTokens: 500 };
        const html = render({ ...stats, totals: { ...only, sessionCount: 1, turnCount: 1 }, dailySeries: [{ ...only, date: "2026-03-18", turns: 1, byAgent: { kimi: 0 } }], byAgent: [{ ...only, agent: "kimi", turns: 1 }] });
        expect(html).toContain("$0.00");
        expect(html).not.toContain("NaN");
        expect(html).not.toContain("stats-hit-rate");
    });
});
