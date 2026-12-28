import type { sessionsApi } from "@/api/sessions";
import { textMatches } from "./searchModel";
import { activityAt, displayPath, parseMetadata, sessionTitle } from "./sessionModel";

type Page = Awaited<ReturnType<typeof sessionsApi.archived>>;

function entry(row: Page["sessions"][number]) {
    const meta = parseMetadata(row.metadata);
    return {
        id: row.id,
        at: activityAt(row),
        title: sessionTitle(meta) || row.id.slice(0, 8),
        subtitle: [meta.host, displayPath(meta)].filter(Boolean).join(" · "),
        agent: meta.flavor?.split(":")[0]?.trim() || "",
    };
}

type Entry = ReturnType<typeof entry>;
export type Archive = {
    rows: Entry[];
    seen: Set<string>;
    cursors: Set<string>;
    cursor: string | undefined | null;
};

// undefined requests the first page, null marks exhaustion.
export const initialArchive: Archive = { rows: [], seen: new Set(), cursors: new Set(), cursor: undefined };

export function appendPage(state: Archive, page: Page): Archive {
    const seen = new Set(state.seen);
    const rows = [...state.rows];
    for (const row of page.sessions) {
        if (seen.has(row.id)) continue;
        seen.add(row.id);
        rows.push(entry(row));
    }
    const cursors = new Set(state.cursors);
    const cursor = page.hasNext && page.nextCursor && !cursors.has(page.nextCursor) ? page.nextCursor : null;
    if (cursor) cursors.add(cursor);
    return { rows, seen, cursors, cursor };
}

export function removeArchived(state: Archive, id: string): Archive {
    // Keep restored IDs in seen in case a request already in flight includes them.
    return { ...state, rows: state.rows.filter((row) => row.id !== id) };
}

export function archiveView(state: Archive, now: number, query: string, agent: string, loading: boolean) {
    // Match the server's activity order. Local midnights account for daylight saving.
    const date = new Date(now);
    const today = date.setHours(0, 0, 0, 0);
    const week = new Date(today);
    const monday = week.setDate(week.getDate() - (week.getDay() + 6) % 7);
    const yesterday = date.setDate(date.getDate() - 1);
    const groups = { archiveToday: [] as Entry[], archiveYesterday: [] as Entry[], archiveWeek: [] as Entry[], archiveOlder: [] as Entry[] };
    const agents = new Set<string>();
    let count = 0;
    for (const row of state.rows) {
        if (row.agent) agents.add(row.agent);
        if (agent && agent !== row.agent) continue;
        if (!textMatches(query, [row.title, row.subtitle, row.agent, row.id])) continue;
        const key = row.at >= today ? "archiveToday" : row.at >= yesterday ? "archiveYesterday" : row.at >= monday ? "archiveWeek" : "archiveOlder";
        groups[key].push(row);
        count++;
    }
    if (agent) agents.add(agent);
    const status = loading ? "loading" : state.cursor !== null ? "more" : !state.rows.length ? "empty" : count ? "end" : "noMatches";
    return { groups, agents: [...agents].sort(), count, status };
}
