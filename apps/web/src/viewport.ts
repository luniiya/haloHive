import { viewportBox } from "@/sessions/viewportModel";

/**
 * Call once at boot: keeps the app shell (#root) exactly on the visible part of the window. Android resizes the
 * page for the keyboard by itself (`interactive-widget` in index.html); iOS and older browsers lay the keyboard
 * over the page and pan it instead, so the shell follows visualViewport there. The document never scrolls.
 */
export function watchViewport() {
    const root = document.documentElement;
    const vv = window.visualViewport;
    const update = () => {
        const zoomed = vv ? vv.scale > 1.01 : false;
        if (!zoomed && (window.scrollX !== 0 || window.scrollY !== 0)) window.scrollTo(0, 0);
        const box = vv ? viewportBox(vv) : null;
        if (box) {
            root.style.setProperty("--app-top", `${box.top}px`);
            root.style.setProperty("--app-height", `${box.height}px`);
        } else {
            root.style.removeProperty("--app-top");
            root.style.removeProperty("--app-height");
        }
    };
    update();
    vv?.addEventListener("resize", update);
    vv?.addEventListener("scroll", update);
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update);
}
