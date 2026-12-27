/** Device-local preferences (theme, language), kept in localStorage. */

export type ThemePref = "system" | "light" | "dark";
export const THEME_PREFS: readonly ThemePref[] = ["system", "light", "dark"];
export const THEME_KEY = "halohive.theme";
export const LOCALE_KEY = "halohive.locale";

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export function readTheme(store: Store): ThemePref {
    const v = store.getItem(THEME_KEY);
    return v === "light" || v === "dark" ? v : "system";
}

export const resolveTheme = (pref: ThemePref, systemDark: boolean): "light" | "dark" => (pref === "system" ? (systemDark ? "dark" : "light") : pref);

/** The chosen language tag, or null to follow the browser. */
export const readLocale = (store: Store): string | null => store.getItem(LOCALE_KEY) || null;

export function writePref(store: Store, key: string, value: string | null) {
    if (value === null || value === "system") store.removeItem(key);
    else store.setItem(key, value);
}

/** Tags to pick a locale from: the stored choice first, then the browser's. */
export const localeTags = (stored: string | null, browser: readonly string[]) => (stored ? [stored, ...browser] : browser);
