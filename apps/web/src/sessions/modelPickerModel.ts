import type { ModelChoice } from "./controlsModel";
import { textMatches } from "./searchModel";

/** The search field shows only when the list is long enough to need it. */
export const SEARCH_FROM = 10;

export const showModelSearch = (models: readonly ModelChoice[]) => models.length >= SEARCH_FROM;

/** Models whose name, id or description contains every word of `query` (case- and accent-insensitive). */
export const filterModels = (models: readonly ModelChoice[], query: string): ModelChoice[] => models.filter((m) => textMatches(query, [m.name, m.id, m.description]));

/** The chosen model when it is none of the listed ones (typed in by hand), else null. */
export function customModelOf(models: readonly ModelChoice[], modelId: string | null): string | null {
    const id = modelId?.trim();
    if (!id || models.some((m) => m.id === id)) return null;
    return id;
}

/** A typed model id, trimmed, or null when blank. */
export function readCustomModel(raw: string): string | null {
    const id = raw.trim();
    return id ? id : null;
}

export function recentModels(raw: string | null, picked?: string): string[] {
    let list: unknown;
    try {
        list = JSON.parse(raw ?? "[]");
    } catch {
        list = [];
    }
    const ids = [picked, ...(Array.isArray(list) ? list : [])].filter((id): id is string => typeof id === "string" && !!id);
    return [...new Set(ids)].slice(0, 5);
}

export function pinRecent(models: ModelChoice[], recent: string[]) {
    const rank = new Map(recent.map((id, i) => [id, i]));
    return models.slice().sort((a, b) => (rank.get(a.id) ?? recent.length) - (rank.get(b.id) ?? recent.length));
}

export function modelTags(id: string) {
    const slash = id.indexOf("/");
    return { provider: slash > 0 ? id.slice(0, slash) : null, free: /-free$/i.test(id) };
}
