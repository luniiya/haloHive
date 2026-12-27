import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

import { stripEdges } from "@/sessions/stripModel";

/** One line of controls that scrolls sideways when it doesn't fit, fading out at each edge that hides more. */
export function ScrollStrip({ className, children }: { className: string; children: ReactNode }) {
    const strip = useRef<HTMLDivElement>(null);
    const line = useRef<HTMLDivElement>(null);
    const [edges, setEdges] = useState({ start: true, end: true });

    const measure = () => {
        if (!strip.current) return;
        const next = stripEdges(strip.current);
        setEdges((prev) => (prev.start === next.start && prev.end === next.end ? prev : next));
    };

    // the strip changes width with the screen, the line with its controls
    useLayoutEffect(() => {
        measure();
        if (typeof ResizeObserver === "undefined") return;
        const ro = new ResizeObserver(measure);
        ro.observe(strip.current!);
        ro.observe(line.current!);
        return () => ro.disconnect();
    }, []);

    return (
        <div className={`scroll-strip ${className}`} ref={strip} onScroll={measure} data-more-start={!edges.start || undefined} data-more-end={!edges.end || undefined}>
            <div className="scroll-strip-line" ref={line}>
                {children}
            </div>
        </div>
    );
}
