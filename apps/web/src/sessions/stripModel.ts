export type StripBox = { scrollLeft: number; scrollWidth: number; clientWidth: number };

/** Whether a sideways-scrolling line sits at its start / end. Sub-pixel scroll positions count as there. */
export function stripEdges({ scrollLeft, scrollWidth, clientWidth }: StripBox): { start: boolean; end: boolean } {
    return { start: scrollLeft <= 1, end: scrollLeft + clientWidth >= scrollWidth - 2 };
}
