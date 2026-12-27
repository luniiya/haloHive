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
