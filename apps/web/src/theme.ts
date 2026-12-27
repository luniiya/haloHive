import { readTheme, resolveTheme, type ThemePref } from "@/sessions/prefsModel";

const DARK = "(prefers-color-scheme: dark)";
const listeners = new Set<() => void>();

/** Sets data-theme on <html> from the stored pref (index.html does the same before first paint). */
export function applyTheme(pref: ThemePref = readTheme(localStorage)) {
    const theme = resolveTheme(pref, window.matchMedia(DARK).matches);
    const root = document.documentElement;
    if (root.dataset.theme !== theme) root.dataset.theme = theme;
    for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) meta.content = theme === "dark" ? "#0f0f10" : "#f2f2f3";
    for (const l of listeners) l();
}

/** Call once at boot: follows OS changes while the pref is "system". */
export function watchTheme() {
    applyTheme();
    window.matchMedia(DARK).addEventListener("change", () => applyTheme());
}

export function onThemeChange(cb: () => void) {
    listeners.add(cb);
    return () => void listeners.delete(cb);
}
