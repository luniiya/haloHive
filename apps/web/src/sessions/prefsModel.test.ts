import { expect, it } from "vitest";

import { localeTags, readLocale, readTheme, resolveTheme, THEME_KEY, writePref } from "./prefsModel";

const mem = () => {
    const m = new Map<string, string>();
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), m };
};

it("theme pref defaults to system and resolves against the OS", () => {
    const s = mem();
    expect(readTheme(s)).toBe("system");
    s.setItem(THEME_KEY, "bogus");
    expect(readTheme(s)).toBe("system");
    writePref(s, THEME_KEY, "dark");
    expect(readTheme(s)).toBe("dark");
    writePref(s, THEME_KEY, "system");
    expect(s.m.has(THEME_KEY)).toBe(false);
    expect(resolveTheme("system", true)).toBe("dark");
    expect(resolveTheme("light", true)).toBe("light");
});

it("locale choice goes ahead of the browser's", () => {
    const s = mem();
    expect(readLocale(s)).toBeNull();
    expect(localeTags(null, ["de-DE"])).toEqual(["de-DE"]);
    expect(localeTags("ja", ["de-DE"])).toEqual(["ja", "de-DE"]);
});
