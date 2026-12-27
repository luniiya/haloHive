import { useLayoutEffect, useRef } from "react";

/**
 * A highlight that slides to the selected button of its parent bar (pill tabs, the panel rail).
 * Put it as the last child; it follows `aria-selected` / `aria-pressed` / `aria-current` and size changes.
 */
export function PillIndicator() {
    const ref = useRef<HTMLSpanElement>(null);
    useLayoutEffect(() => {
        const el = ref.current;
        const bar = el?.parentElement;
        if (!el || !bar) return;
        const place = () => {
            const on = bar.querySelector<HTMLElement>(':scope > [aria-selected="true"], :scope > [aria-pressed="true"], :scope > [aria-current="page"]');
            if (!on) {
                el.style.opacity = "0";
                return;
            }
            el.style.opacity = "1";
            el.style.left = `${on.offsetLeft}px`;
            el.style.top = `${on.offsetTop}px`;
            el.style.width = `${on.offsetWidth}px`;
            el.style.height = `${on.offsetHeight}px`;
        };
        place();
        // the first placement jumps, later ones slide
        const frame = requestAnimationFrame(() => el.setAttribute("data-ready", "true"));
        const mo = new MutationObserver(place);
        mo.observe(bar, { attributes: true, subtree: true, childList: true, attributeFilter: ["aria-selected", "aria-pressed", "aria-current", "class"] });
        const ro = typeof ResizeObserver === "function" ? new ResizeObserver(place) : null;
        ro?.observe(bar);
        return () => {
            cancelAnimationFrame(frame);
            mo.disconnect();
            ro?.disconnect();
        };
    }, []);
    return <span ref={ref} className="pill-indicator" aria-hidden="true" />;
}
