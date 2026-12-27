import { useEffect, type RefObject } from "react";

/** While `open`, a pointer press outside `wrap` (and `panel`, for a popover drawn elsewhere) or Escape calls `close`. */
export function useDismiss(wrap: RefObject<HTMLElement | null>, open: boolean, close: () => void, panel?: RefObject<HTMLElement | null>) {
    useEffect(() => {
        if (!open) return;
        const away = (e: PointerEvent) => {
            const at = e.target as Node;
            if (!wrap.current?.contains(at) && !panel?.current?.contains(at)) close();
        };
        const esc = (e: KeyboardEvent) => e.key === "Escape" && close();
        document.addEventListener("pointerdown", away);
        document.addEventListener("keydown", esc);
        return () => {
            document.removeEventListener("pointerdown", away);
            document.removeEventListener("keydown", esc);
        };
    }, [open, wrap, close, panel]);
}
