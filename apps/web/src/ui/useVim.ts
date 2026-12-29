import { useSyncExternalStore } from "react";
import { PHONE, useMediaQuery } from "./useMediaQuery";

const key = "halohive.vim";
function subscribe(refresh: () => void) {
    window.addEventListener(key, refresh);
    window.addEventListener("storage", refresh);
    return () => {
        window.removeEventListener(key, refresh);
        window.removeEventListener("storage", refresh);
    };
}

export function setVim(enabled: boolean) {
    localStorage.setItem(key, enabled ? "1" : "0");
    window.dispatchEvent(new Event(key));
}

export function useVim() {
    return useSyncExternalStore(subscribe, () => localStorage.getItem(key) === "1", () => false);
}

export function useDesktopVim() {
    const enabled = useVim();
    const phone = useMediaQuery(PHONE);
    const touch = useMediaQuery("(pointer: coarse)");
    return enabled && !phone && !touch;
}
