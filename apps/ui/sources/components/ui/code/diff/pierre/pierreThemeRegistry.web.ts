import { registerCustomTheme } from '@pierre/diffs';
import {
    getHaloHiveTextMateThemeRegistration,
    HALOHIVE_TEXTMATE_THEME_IDS,
    resolveHaloHiveTextMateThemeId,
} from '@/components/ui/code/highlighting/shiki/halohiveTextMateTheme';

let registered = false;
const registeredThemeIds = new Set<string>();

export const HALOHIVE_PIERRE_THEME_IDS = Object.freeze({
    light: HALOHIVE_TEXTMATE_THEME_IDS.light,
    dark: HALOHIVE_TEXTMATE_THEME_IDS.dark,
} as const);

export type HaloHivePierreThemeIds = Readonly<{
    light: string;
    dark: string;
}>;

export function ensureHaloHivePierreThemesRegistered(): void {
    if (registered) return;
    registered = true;

    registerCustomTheme(HALOHIVE_PIERRE_THEME_IDS.light, async () => (
        getHaloHiveTextMateThemeRegistration({ isDark: false })
    ));

    registerCustomTheme(HALOHIVE_PIERRE_THEME_IDS.dark, async () => (
        getHaloHiveTextMateThemeRegistration({ isDark: true })
    ));
    registeredThemeIds.add(HALOHIVE_PIERRE_THEME_IDS.light);
    registeredThemeIds.add(HALOHIVE_PIERRE_THEME_IDS.dark);
}

export function resolveHaloHivePierreThemeIds(params: Readonly<{ isDark: boolean; colors?: Record<string, unknown> | null }>): HaloHivePierreThemeIds {
    if (!params.colors) return HALOHIVE_PIERRE_THEME_IDS;
    const dynamicId = resolveHaloHiveTextMateThemeId({ isDark: params.isDark, colors: params.colors });
    return {
        light: params.isDark ? HALOHIVE_PIERRE_THEME_IDS.light : dynamicId,
        dark: params.isDark ? dynamicId : HALOHIVE_PIERRE_THEME_IDS.dark,
    };
}

export function ensureHaloHivePierreThemeRegistered(params: Readonly<{ isDark: boolean; colors?: Record<string, unknown> | null }>): void {
    ensureHaloHivePierreThemesRegistered();
    if (!params.colors) return;
    const id = resolveHaloHiveTextMateThemeId({ isDark: params.isDark, colors: params.colors });
    if (registeredThemeIds.has(id)) return;
    registeredThemeIds.add(id);
    registerCustomTheme(id, async () => (
        getHaloHiveTextMateThemeRegistration({ isDark: params.isDark, colors: params.colors })
    ));
}
