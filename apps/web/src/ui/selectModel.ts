/** Pure helpers behind the shared Select: where its list opens and how the keyboard moves through it. */

export type Placement = "top" | "bottom";

/** The list's fixed-position box, in viewport pixels. */
export type ListBox = {
    placement: Placement;
    top: number;
    left: number;
    minWidth: number;
    maxHeight: number;
};

type Rect = { top: number; bottom: number; left: number; width: number };
type Viewport = { width: number; height: number };

/** Space kept between the trigger and the list, and between the list and the viewport edge. */
export const GAP = 6;
export const EDGE = 8;
/** The tallest the list grows before it scrolls. */
export const MAX_LIST_HEIGHT = 320;

/**
 * Places the list under the trigger, or over it when the list does not fit below and there is more room above
 * (a trigger in the bottom composer opens upward). The list scrolls when neither side fits it whole, and is kept
 * at least as wide as the trigger and inside the viewport.
 */
export function placeList(trigger: Rect, list: { width: number; height: number }, view: Viewport): ListBox {
    const want = Math.min(list.height, MAX_LIST_HEIGHT);
    const below = view.height - trigger.bottom - GAP - EDGE;
    const above = trigger.top - GAP - EDGE;
    const placement: Placement = below >= want || below >= above ? "bottom" : "top";
    const room = placement === "bottom" ? below : above;
    const minWidth = Math.min(trigger.width, view.width - EDGE * 2);
    const left = Math.max(EDGE, Math.min(trigger.left, view.width - EDGE - Math.max(minWidth, list.width)));
    const maxHeight = Math.max(0, Math.min(MAX_LIST_HEIGHT, room));
    const top = placement === "bottom" ? trigger.bottom + GAP : trigger.top - GAP - Math.min(list.height, maxHeight);
    return { placement, top, left, minWidth, maxHeight };
}

type Item = { disabled?: boolean };

/** The next enabled index from `from` going `step` (+1 or -1), stopping at the ends. Stays put if there is none. */
export function stepIndex(items: readonly Item[], from: number, step: 1 | -1): number {
    for (let i = from + step; i >= 0 && i < items.length; i += step) if (!items[i]!.disabled) return i;
    return from;
}

/** The first enabled index, or the last one with `fromEnd`; -1 when every item is disabled. */
export function edgeIndex(items: readonly Item[], fromEnd = false): number {
    const start = fromEnd ? items.length : -1;
    const found = stepIndex(items, start, fromEnd ? -1 : 1);
    return found === start ? -1 : found;
}

/** The index the list highlights when it opens: the chosen item if enabled, else the first enabled one. */
export function openIndex(items: readonly (Item & { value: string })[], value: string): number {
    const at = items.findIndex((o) => o.value === value);
    return at >= 0 && !items[at]!.disabled ? at : edgeIndex(items);
}

/**
 * Type-ahead: the next enabled item after `from` whose label starts with `query`, wrapping around.
 * When the query repeats one letter ("aaa"), cycles through the items starting with that letter.
 */
export function matchIndex(items: readonly (Item & { label: string })[], from: number, query: string): number {
    const q = query.toLocaleLowerCase();
    if (!q) return from;
    const cycle = [...q].every((c) => c === q[0]);
    const needle = cycle ? q[0]! : q;
    const n = items.length;
    const offset = cycle || from < 0 ? 1 : 0;
    for (let k = 0; k < n; k++) {
        const i = (((from + offset + k) % n) + n) % n;
        const item = items[i]!;
        if (!item.disabled && item.label.toLocaleLowerCase().startsWith(needle)) return i;
    }
    return from;
}
