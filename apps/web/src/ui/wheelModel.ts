/** What a wheel event means on a zoomable view: a pinch or a mouse wheel zooms, a two-finger trackpad slide pans. */
export type WheelIntent = "zoom" | "pan";

export type WheelLike = {
    ctrlKey: boolean;
    deltaMode: number;
    deltaX: number;
    deltaY: number;
    timeStamp: number;
    /** Chrome/Safari's legacy field: a mouse notch is a multiple of 120 there, a trackpad almost never is. */
    wheelDeltaY?: number;
};

/** Events this close together belong to one trackpad slide (its momentum tail included). */
export const PAN_STREAK_MS = 250;

/**
 * Sorts a wheel event. `last` is the previous pan event of this view, so a slide that starts sideways keeps panning
 * when it turns straight up or down. Reads `deltaMode` first: Firefox reports a mouse wheel in lines only then.
 */
export function wheelIntent(e: WheelLike, last: { intent: WheelIntent; at: number } | null): WheelIntent {
    // trackpad pinch (and Ctrl+wheel) arrives as a wheel event with ctrlKey set
    if (e.ctrlKey) return "zoom";
    const mode = e.deltaMode;
    if (last?.intent === "pan" && e.timeStamp - last.at < PAN_STREAK_MS) return "pan";
    if (mode !== 0) return "zoom";
    if (e.deltaX !== 0) return "pan";
    if (e.wheelDeltaY && e.wheelDeltaY % 120 === 0) return "zoom";
    if (Number.isInteger(e.deltaY) && Math.abs(e.deltaY) >= 50) return "zoom";
    return "pan";
}

/** Keeps the last pan per view and classifies each wheel event of it. */
export function wheelSorter() {
    let last: { intent: WheelIntent; at: number } | null = null;
    return (e: WheelLike): WheelIntent => {
        const intent = wheelIntent(e, last);
        last = intent === "pan" ? { intent, at: e.timeStamp } : null;
        return intent;
    };
}
