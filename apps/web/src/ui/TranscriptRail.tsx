import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from "react";

import { t } from "@/i18n";
import { activeTurn, dragScroll, lensMarks, nearestMark, railPositions, railTurns, viewportBand } from "@/transcript/railModel";
import type { TranscriptItem } from "@/transcript/transcriptModel";

/** Offset of a sent message inside the scroller, or null when it isn't rendered. */
function turnTop(scroller: HTMLElement, key: string): number | null {
    const el = scroller.querySelector<HTMLElement>(`[data-turn="${CSS.escape(key)}"]`);
    if (!el) return null;
    return el.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop;
}

type Measure = { tops: (number | null)[]; scrollTop: number; viewHeight: number; scrollHeight: number };

/** Marks closer than this (px) to the pointer get bigger and darker. */
const NEAR = 40;

/**
 * A map of the conversation in place of the scrollbar: one mark per message you sent, placed where it sits in
 * the transcript, and a band over the part on screen (drag it to scroll). Hovering spreads the marks near the
 * pointer apart and previews the closest one; clicking jumps to it.
 */
export function TranscriptRail({ items, scroller }: { items: TranscriptItem[]; scroller: RefObject<HTMLDivElement | null> }) {
    const turns = useMemo(() => railTurns(items), [items]);
    const track = useRef<HTMLDivElement>(null);
    const [railHeight, setRailHeight] = useState(0);
    const [m, setM] = useState<Measure>({ tops: [], scrollTop: 0, viewHeight: 0, scrollHeight: 0 });
    const [pointer, setPointer] = useState<number | null>(null);
    const drag = useRef<{ y: number; scroll: number } | null>(null);
    const [dragging, setDragging] = useState(false);

    useEffect(() => {
        const el = scroller.current;
        if (!el) return;
        let frame = 0;
        const update = () => {
            frame = 0;
            setM({ tops: turns.map((turn) => turnTop(el, turn.key)), scrollTop: el.scrollTop, viewHeight: el.clientHeight, scrollHeight: el.scrollHeight });
        };
        const schedule = () => {
            if (!frame) frame = requestAnimationFrame(update);
        };
        update();
        el.addEventListener("scroll", schedule, { passive: true });
        // the transcript grows (streaming, images loading, older messages) without scrolling
        const resize = new ResizeObserver(schedule);
        resize.observe(el);
        for (const child of Array.from(el.children)) resize.observe(child);
        return () => {
            el.removeEventListener("scroll", schedule);
            resize.disconnect();
            if (frame) cancelAnimationFrame(frame);
        };
    }, [scroller, turns]);

    useEffect(() => {
        const el = track.current;
        if (!el) return;
        const resize = new ResizeObserver(() => setRailHeight(el.clientHeight));
        resize.observe(el);
        setRailHeight(el.clientHeight);
        return () => resize.disconnect();
    }, [turns.length >= 2]);

    if (turns.length < 2) return null;

    const active = activeTurn(m.tops.map((top) => top ?? Number.POSITIVE_INFINITY), m.scrollTop, m.viewHeight, m.scrollHeight);
    const base = railPositions(m.tops, m.scrollHeight).map((p) => (p === null ? null : p * railHeight));
    const lens = dragging ? null : pointer;
    const ys = lensMarks(base, lens);
    const hovered = lens === null ? -1 : nearestMark(ys, lens);
    const band = viewportBand(m.scrollTop, m.viewHeight, m.scrollHeight);
    const scrollable = m.scrollHeight > m.viewHeight + 1;

    const jump = (key: string) => {
        const el = scroller.current;
        const top = el && turnTop(el, key);
        if (el && top !== null && top !== undefined) el.scrollTo({ top: Math.max(0, top - 16), behavior: "smooth" });
    };
    const pointerY = (e: { clientY: number }) => e.clientY - (track.current?.getBoundingClientRect().top ?? 0);

    const onBandDown = (e: ReactPointerEvent<HTMLDivElement>) => {
        const el = scroller.current;
        if (!el || e.button !== 0) return;
        e.preventDefault();
        e.stopPropagation();
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = { y: e.clientY, scroll: el.scrollTop };
        setDragging(true);
    };
    const onBandMove = (e: ReactPointerEvent<HTMLDivElement>) => {
        const el = scroller.current;
        if (!el || !drag.current) return;
        el.scrollTop = dragScroll(drag.current.scroll, e.clientY - drag.current.y, railHeight, el.scrollHeight, el.clientHeight);
    };
    const onBandUp = () => {
        drag.current = null;
        setDragging(false);
    };

    const shown = hovered >= 0 ? turns[hovered] : null;
    const shownY = hovered >= 0 ? (ys[hovered] ?? null) : null;

    return (
        <nav className="transcript-rail desktop-only" aria-label={t("jumpToMessage")} data-testid="transcript-rail" data-dragging={dragging}>
            <div
                className="rail-track"
                ref={track}
                onPointerMove={(e) => e.pointerType === "mouse" && setPointer(pointerY(e))}
                onPointerLeave={() => setPointer(null)}
                onClick={(e) => {
                    const y = pointerY(e);
                    const turn = turns[nearestMark(lensMarks(base, y), y)];
                    if (turn) jump(turn.key);
                }}
            >
                {scrollable && (
                    <div
                        className="rail-band"
                        style={{ top: `${band.top * 100}%`, height: `${band.height * 100}%` }}
                        onPointerDown={onBandDown}
                        onPointerMove={onBandMove}
                        onPointerUp={onBandUp}
                        onPointerCancel={onBandUp}
                        onClick={(e) => e.stopPropagation()}
                        data-testid="rail-band"
                    />
                )}
                {turns.map((turn, i) => {
                    const y = ys[i] ?? null;
                    if (y === null) return null;
                    const near = lens !== null && Math.abs(y - lens) < NEAR;
                    return (
                        <button
                            key={turn.key}
                            className="rail-bar"
                            style={{ top: y }}
                            data-active={i === active}
                            data-near={near}
                            data-hover={i === hovered}
                            aria-label={turn.text}
                            aria-current={i === active ? "location" : undefined}
                            onClick={(e) => {
                                e.stopPropagation();
                                jump(turn.key);
                            }}
                        />
                    );
                })}
            </div>
            {shown && shownY !== null && (
                <div className="rail-preview" style={{ top: shownY + 6 }} data-testid="rail-preview" aria-hidden>
                    <div className="rail-preview-text">{shown.text}</div>
                    {shown.reply && <div className="rail-preview-reply">{shown.reply}</div>}
                </div>
            )}
        </nav>
    );
}
