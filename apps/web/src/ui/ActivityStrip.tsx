import { memo, useLayoutEffect, useMemo, useRef, useState } from "react";

import { t } from "@/i18n";
import { stripEdges } from "@/sessions/stripModel";
import { pillArg, stepState, type Step } from "@/transcript/activityModel";
import { toolSummary } from "@/transcript/toolSummary";
import { IconChevron } from "./icons";
import { ToolImages } from "./ToolImages";
import { ToolBody } from "./Transcript";

/**
 * One line of pills for a run of agent actions. New pills land on the right and the line follows
 * them; once it overflows, the arrows page back and forth. Clicking a pill opens its details below.
 */
export const ActivityStrip = memo(function ActivityStrip({ steps, home }: { steps: Step[]; home?: string }) {
    const track = useRef<HTMLDivElement>(null);
    // pills present on first render appear without the entry animation
    const initial = useRef(steps.length).current;
    // follows the newest pill until the user scrolls back; scrolling to the end again re-pins it
    const pinned = useRef(true);
    const [edges, setEdges] = useState({ start: true, end: true });
    const [open, setOpen] = useState<string | null>(null);

    const measure = () => {
        const el = track.current;
        if (!el) return;
        const { start, end } = stripEdges(el);
        setEdges((prev) => (prev.start === start && prev.end === end ? prev : { start, end }));
        return end;
    };
    // where our own last jump left the line
    const placed = useRef(0);
    const stick = () => {
        const el = track.current;
        if (el && pinned.current) {
            el.scrollLeft = el.scrollWidth;
            placed.current = el.scrollLeft;
        }
        measure();
    };
    // Only the user unpins. Our own jump's scroll event arrives a frame late, when a growing pill
    // has already moved the end further right; it still sits where we put it, so it is not the user.
    const onScroll = () => {
        const el = track.current;
        const end = measure();
        if (!el || end === undefined) return;
        if (end) pinned.current = true;
        else if (Math.abs(el.scrollLeft - placed.current) > 2) pinned.current = false;
        else stick();
    };

    // Pin to the end on every change. The observer watches the line and each pill, so the end is
    // followed frame by frame while a new pill grows into its slot.
    useLayoutEffect(() => {
        const el = track.current;
        if (!el) return;
        stick();
        const id = requestAnimationFrame(stick);
        if (typeof ResizeObserver === "undefined") return () => cancelAnimationFrame(id);
        const ro = new ResizeObserver(stick);
        ro.observe(el);
        for (const pill of Array.from(el.children)) ro.observe(pill);
        return () => {
            cancelAnimationFrame(id);
            ro.disconnect();
        };
    }, [steps.length]);

    const page = (dir: -1 | 1) => {
        const el = track.current;
        if (el) el.scrollBy({ left: dir * el.clientWidth * 0.7, behavior: "smooth" });
    };

    const shown = open ? steps.find((s) => s.key === open) : undefined;
    // pictures the tools showed the agent stay in view under the line, not hidden in a pill
    const images = useMemo(() => steps.flatMap((s) => (s.kind === "tool" && s.images) || []), [steps]);

    return (
        <div className="activity" data-testid="activity">
            <div className="activity-row">
                <button type="button" className="activity-arrow" data-side="start" hidden={edges.start} aria-label={t("earlierSteps")} onClick={() => page(-1)}>
                    <IconChevron size={14} />
                </button>
                <div className="activity-track" ref={track} onScroll={onScroll} data-more-start={!edges.start || undefined} data-more-end={!edges.end || undefined}>
                    {steps.map((step, i) => {
                        const state = stepState(step);
                        const name = step.kind === "thinking" ? t("thinking") : step.name;
                        const arg = pillArg(step, home);
                        return (
                            <button
                                key={step.key}
                                type="button"
                                className="pill"
                                data-state={state}
                                data-kind={step.kind}
                                data-new={i >= initial || undefined}
                                aria-pressed={open === step.key}
                                title={arg.text ? `${name} ${arg.text}` : name}
                                onClick={() => setOpen(open === step.key ? null : step.key)}
                            >
                                <IconChevron className="chev" size={14} />
                                <span className="pill-name">{name}</span>
                                {arg.text && (
                                    <span className="pill-arg" data-path={arg.path || undefined}>
                                        <bdi>{arg.text}</bdi>
                                    </span>
                                )}
                                {state !== "done" && <span className="pill-dot" aria-hidden />}
                            </button>
                        );
                    })}
                </div>
                <button type="button" className="activity-arrow" data-side="end" hidden={edges.end} aria-label={t("laterSteps")} onClick={() => page(1)}>
                    <IconChevron size={14} />
                </button>
            </div>
            <ToolImages images={images} />
            {shown && (
                <div className="activity-detail fold-body" data-testid="activity-detail">
                    {shown.kind === "thinking" ? (
                        <div className="thinking-body">{shown.text}</div>
                    ) : (
                        <>
                            <div className="activity-detail-head">
                                <span className="tool-name">{shown.name}</span>
                                <span className="tool-arg">{toolSummary(shown.input, home)}</span>
                            </div>
                            <ToolBody item={shown} images={false} />
                        </>
                    )}
                </div>
            )}
        </div>
    );
});
