import { useEffect } from "react";

import { isTextField, keyboardOpen } from "@/sessions/keyboardModel";

/** Puts `kb-open` on <html> while the on-screen keyboard is up, so the phone tab row can step aside. */
export function useKeyboardOpen() {
    useEffect(() => {
        const vv = window.visualViewport ?? null;
        const root = document.documentElement;
        let width = window.innerWidth;
        let tallest = vv?.height ?? null;
        const update = () => {
            if (vv) {
                // a new width (rotation) starts over; otherwise remember the tallest height seen
                if (window.innerWidth !== width) {
                    width = window.innerWidth;
                    tallest = vv.height;
                }
                tallest = Math.max(tallest ?? 0, vv.height);
            }
            const open = keyboardOpen(isTextField(document.activeElement), vv?.height ?? null, tallest);
            root.classList.toggle("kb-open", open);
        };
        // focus lands before the keyboard finishes opening; the resize that follows settles it
        const onFocus = () => requestAnimationFrame(update);
        vv?.addEventListener("resize", update);
        document.addEventListener("focusin", onFocus);
        document.addEventListener("focusout", onFocus);
        return () => {
            vv?.removeEventListener("resize", update);
            document.removeEventListener("focusin", onFocus);
            document.removeEventListener("focusout", onFocus);
            root.classList.remove("kb-open");
        };
    }, []);
}
