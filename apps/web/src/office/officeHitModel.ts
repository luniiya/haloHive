export type AgentBounds = { id: string; left: number; top: number; width: number; height: number };
type Point = { x: number; y: number };

/** Bounds are recorded in paint order, in unscaled canvas pixels. */
export function agentAtPoint(bounds: readonly AgentBounds[], point: Point, rect: Pick<DOMRect, "left" | "top" | "width" | "height">, artW: number, artH: number) {
    if (!rect.width || !rect.height) return null;
    const x = ((point.x - rect.left) / rect.width) * artW;
    const y = ((point.y - rect.top) / rect.height) * artH;
    return bounds.findLast((b) => x >= b.left && x < b.left + b.width && y >= b.top && y < b.top + b.height)?.id ?? null;
}

/** Measure displacement from the press so small back-and-forth finger movements stay a tap. */
export function pastDragThreshold(start: Point, now: Point, touch: boolean) {
    return Math.hypot(now.x - start.x, now.y - start.y) > (touch ? 10 : 5);
}
