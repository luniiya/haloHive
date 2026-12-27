import { useSyncExternalStore } from "react";

/** The phone layout's breakpoint, the same one styles.css uses. */
export const PHONE = "(max-width: 760px)";

/** Whether a media query matches now, re-rendering when it flips (rotation, resize). */
export function useMediaQuery(query: string): boolean {
    return useSyncExternalStore(
        (onChange) => {
            if (typeof window === "undefined" || typeof window.matchMedia !== "function") return () => {};
            const mq = window.matchMedia(query);
            mq.addEventListener("change", onChange);
            return () => mq.removeEventListener("change", onChange);
        },
        () => typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia(query).matches,
        () => false,
    );
}
