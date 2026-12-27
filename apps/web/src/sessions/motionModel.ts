import { isRootPage } from "./phoneNavModel";

/** Which way a route change should move on screen. */
export type NavMotion = "push" | "pop" | "fade" | null;

/** How deep a path sits: "/" is 0, "/s/x" and "/settings" are 1, "/settings/account" is 2. */
export function routeDepth(path: string): number {
    const parts = path.split("/").filter(Boolean);
    if (parts.length === 0) return 0;
    // "/s/:id", "/machines/:id", "/automations/:id" are one screen deep, their id is not a level
    if (parts[0] === "s") return 1;
    return parts.length;
}

/**
 * Phone: going deeper slides the new screen in from the right (push), going up slides back (pop),
 * a sideways jump fades, and moving between the nav's places (its roots) just switches like a tab.
 * Desktop always fades the main pane. No motion when nothing changed.
 */
export function navMotion(prev: string, next: string, phone: boolean): NavMotion {
    if (prev === next) return null;
    if (!phone) return "fade";
    if (isRootPage(prev) && isRootPage(next)) return null;
    const a = routeDepth(prev);
    const b = routeDepth(next);
    if (b > a) return "push";
    if (b < a) return "pop";
    return "fade";
}

/** Keyframes and timing for each motion (Web Animations API). `scale`/`translate` leave `transform` alone. */
export function motionKeyframes(motion: Exclude<NavMotion, null>): { frames: Keyframe[]; options: KeyframeAnimationOptions } {
    const ease = "cubic-bezier(0.2, 0.8, 0.2, 1)";
    if (motion === "push") return { frames: [{ translate: "32% 0", opacity: 0.4 }, { translate: "0 0", opacity: 1 }], options: { duration: 280, easing: ease } };
    if (motion === "pop") return { frames: [{ translate: "-24% 0", opacity: 0.4 }, { translate: "0 0", opacity: 1 }], options: { duration: 260, easing: ease } };
    return { frames: [{ translate: "0 6px", opacity: 0 }, { translate: "0 0", opacity: 1 }], options: { duration: 180, easing: ease } };
}
