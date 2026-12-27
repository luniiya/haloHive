import { useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";

import { useDismiss } from "./useDismiss";

/**
 * Holds a menu or picker opened from the composer's controls. It renders into the composer itself, because the
 * scrolling controls strip would clip it, and hands the opener's place to the CSS as `--pop-left` / `--pop-bottom`.
 * Mount it only while open.
 */
export function ComposerPopover({ anchor, onClose, children }: { anchor: RefObject<HTMLElement | null>; onClose: () => void; children: ReactNode }) {
    const panel = useRef<HTMLDivElement>(null);
    useDismiss(anchor, true, onClose, panel);
    const [place] = useState(() => {
        const host = anchor.current?.closest<HTMLElement>(".composer");
        if (!host) return null;
        const from = anchor.current!.getBoundingClientRect();
        const box = host.getBoundingClientRect();
        const style = {
            "--pop-left": `${Math.max(0, from.left - box.left - host.clientLeft)}px`,
            "--pop-bottom": `${box.bottom - host.clientTop - from.top}px`,
        } as CSSProperties;
        return { host, style };
    });
    if (!place) return null;
    return createPortal(
        <div ref={panel} className="composer-popover" style={place.style}>
            {children}
        </div>,
        place.host,
    );
}
