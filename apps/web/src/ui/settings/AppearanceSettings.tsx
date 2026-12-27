import { useMemo, useState } from "react";

import { dictionaries, locale, t, type Locale, type MessageKey } from "@/i18n";
import { LOCALE_KEY, readLocale, readTheme, THEME_KEY, THEME_PREFS, writePref, type ThemePref } from "@/sessions/prefsModel";
import { applyTheme } from "@/theme";
import { SettingsPage, SettingsSection } from "./SettingsPage";

const THEME_LABEL: Record<ThemePref, MessageKey> = { system: "themeSystem", light: "themeLight", dark: "themeDark" };

/** Each language named in itself ("Deutsch", "日本語"). */
export function languageName(tag: Locale): string {
    try {
        const name = new Intl.DisplayNames([tag], { type: "language" }).of(tag) ?? tag;
        return name.charAt(0).toLocaleUpperCase(tag) + name.slice(1);
    } catch {
        return tag;
    }
}

export const appearanceSearchTexts = () => [t("appearance"), t("appearanceHint"), t("theme"), ...THEME_PREFS.map((p) => t(THEME_LABEL[p])), t("language"), t("languageHint")];

export function AppearanceSettings() {
    const [theme, setTheme] = useState<ThemePref>(() => readTheme(localStorage));
    const chosenLocale = useMemo(() => readLocale(localStorage), []);
    const languages = useMemo(() => (Object.keys(dictionaries) as Locale[]).map((l) => [l, languageName(l)] as const), []);

    const pickTheme = (p: ThemePref) => {
        setTheme(p);
        writePref(localStorage, THEME_KEY, p);
        applyTheme(p);
    };
    const pickLanguage = (value: string) => {
        writePref(localStorage, LOCALE_KEY, value === "system" ? null : value);
        // every string is read at render from a module-level dictionary; a reload swaps it cleanly
        window.location.reload();
    };

    return (
        <SettingsPage title={t("appearance")} testId="settings-page-appearance">
            <SettingsSection>
                <div className="setting setting-stack">
                    <div className="text">
                        <div className="label" id="theme-label">
                            {t("theme")}
                        </div>
                    </div>
                    <div className="choice-row" role="radiogroup" aria-labelledby="theme-label">
                        {THEME_PREFS.map((p) => (
                            <button key={p} type="button" role="radio" className="choice" aria-checked={theme === p} onClick={() => pickTheme(p)} data-testid={`theme-${p}`}>
                                {t(THEME_LABEL[p])}
                            </button>
                        ))}
                    </div>
                </div>
                <label className="setting">
                    <div className="text">
                        <div className="label">{t("language")}</div>
                        <div className="desc">{t("languageHint")}</div>
                    </div>
                    <select className="input setting-select" value={chosenLocale && chosenLocale in dictionaries ? chosenLocale : "system"} onChange={(e) => pickLanguage(e.target.value)} data-testid="settings-language">
                        <option value="system">
                            {t("themeSystem")} ({languageName(locale)})
                        </option>
                        {languages.map(([l, name]) => (
                            <option key={l} value={l}>
                                {name}
                            </option>
                        ))}
                    </select>
                </label>
            </SettingsSection>
        </SettingsPage>
    );
}
