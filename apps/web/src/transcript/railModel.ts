import type { TranscriptItem } from "./transcriptModel";

/** One stop on the transcript rail: a message you sent and the start of the agent's answer. */
export type RailTurn = { key: string; text: string; reply: string };

/** Squashes whitespace and markdown marks so a message fits a two-line preview. */
export function previewText(text: string, max = 160): string {
    const flat = text
        .replace(/```[\s\S]*?```/g, " ")
        .replace(/[`*_#>]+/g, "")
        .replace(/\s+/g, " ")
        .trim();
    return flat.length > max ? `${flat.slice(0, max - 1).trimEnd()}…` : flat;
}

export function railTurns(items: TranscriptItem[]): RailTurn[] {
    const turns: RailTurn[] = [];
    for (const item of items) {
        if (item.kind === "user") turns.push({ key: item.key, text: previewText(item.text), reply: "" });
        else if (item.kind === "text") {
            const last = turns[turns.length - 1];
            if (last && !last.reply) last.reply = previewText(item.text);
        }
    }
    return turns;
}

/**
 * The turn being read: the last one whose message starts above a line a bit below the top of
 * the view, or the last one once the reader is at the bottom. `tops` are the messages' offsets inside the scroller, in order.
 */
export function activeTurn(tops: number[], scrollTop: number, viewHeight: number, scrollHeight = Number.POSITIVE_INFINITY): number {
    if (tops.length && scrollTop + viewHeight >= scrollHeight - 4) return tops.length - 1;
    const line = scrollTop + Math.min(120, viewHeight / 3);
    let active = 0;
    tops.forEach((top, i) => {
        if (top <= line) active = i;
    });
    return tops.length ? active : -1;
}

/** Where a message sits on the rail, as a fraction (0 top, 1 bottom) of the whole transcript. */
export function railPositions(tops: (number | null)[], scrollHeight: number): (number | null)[] {
    if (scrollHeight <= 0) return tops.map(() => null);
    return tops.map((top) => (top === null ? null : Math.min(1, Math.max(0, top / scrollHeight))));
}

/** The part of the transcript on screen, as fractions of the rail: where it starts and how tall it is. */
export function viewportBand(scrollTop: number, viewHeight: number, scrollHeight: number): { top: number; height: number } {
    if (scrollHeight <= viewHeight || scrollHeight <= 0) return { top: 0, height: 1 };
    const height = viewHeight / scrollHeight;
    return { top: Math.min(1 - height, Math.max(0, scrollTop / scrollHeight)), height };
}

/**
 * Spreads marks apart around the pointer like a magnifier (graphical fisheye): marks within `radius`
 * px of `pointer` move away from it, by up to `strength + 1` times near the center and not at all at the edge,
 * so the order stays the same and nothing jumps. Marks outside the radius stay where they are.
 */
export function fisheye(ys: number[], pointer: number | null, radius = 90, strength = 3): number[] {
    if (pointer === null) return ys;
    return ys.map((y) => {
        const d = y - pointer;
        const dist = Math.abs(d);
        if (dist >= radius) return y;
        const x = dist / radius;
        return pointer + Math.sign(d) * radius * (((strength + 1) * x) / (strength * x + 1));
    });
}

/** Index of the mark closest to the pointer, or -1 when there are none. */
export function nearestMark(ys: (number | null)[], pointer: number): number {
    let best = -1;
    let bestDist = Number.POSITIVE_INFINITY;
    ys.forEach((y, i) => {
        if (y === null) return;
        const dist = Math.abs(y - pointer);
        if (dist < bestDist) {
            best = i;
            bestDist = dist;
        }
    });
    return best;
}

/** Scroll offset for a drag of the viewport band by `dy` rail pixels. */
export function dragScroll(startScroll: number, dy: number, railHeight: number, scrollHeight: number, viewHeight: number): number {
    if (railHeight <= 0) return startScroll;
    return Math.min(Math.max(0, scrollHeight - viewHeight), Math.max(0, startScroll + (dy * scrollHeight) / railHeight));
}

/** `fisheye` over marks that may be unplaced (null): unplaced ones stay null. */
export function lensMarks(ys: (number | null)[], pointer: number | null, radius?: number, strength?: number): (number | null)[] {
    const spread = fisheye(ys.filter((y): y is number => y !== null), pointer, radius, strength);
    let next = 0;
    return ys.map((y) => (y === null ? null : (spread[next++] ?? y)));
}
