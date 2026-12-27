import { useLayoutEffect, useRef, type RefObject } from "react";

import { motionKeyframes, navMotion } from "@/sessions/motionModel";
import { PHONE } from "./useMediaQuery";

const REDUCED = "(prefers-reduced-motion: reduce)";

/** Animates the screen that a route change brings in: a slide on phone, a short fade on desktop. */
export function useRouteMotion(shell: RefObject<HTMLElement | null>, pathname: string) {
    const prev = useRef(pathname);
    useLayoutEffect(() => {
        const from = prev.current;
        prev.current = pathname;
        const root = shell.current;
        if (!root || typeof window.matchMedia !== "function" || matchMedia(REDUCED).matches) return;
        const phone = matchMedia(PHONE).matches;
        const motion = navMotion(from, pathname, phone);
        if (!motion) return;
        // on phone the list is the sidebar, every other screen is the main pane
        const target = root.querySelector<HTMLElement>(phone && pathname === "/" ? ".sidebar" : ".main");
        if (!target?.animate) return;
        const { frames, options } = motionKeyframes(motion);
        target.animate(frames, options);
    }, [pathname, shell]);
}
