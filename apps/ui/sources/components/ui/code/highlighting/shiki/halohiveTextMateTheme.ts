import type { ThemeRegistration } from 'shiki';

import { lightTheme, darkTheme } from '@/theme';
import { buildHaloHiveShikiTheme } from '@/components/ui/code/highlighting/shiki/buildHaloHiveShikiTheme';
import { buildHaloHiveShikiThemeKey } from '@/components/ui/code/highlighting/shiki/halohiveThemeKey';

type HaloHiveThemeLike = typeof lightTheme;
type HaloHiveThemeColorsLike = HaloHiveThemeLike['colors'] | Record<string, unknown>;

export const HALOHIVE_TEXTMATE_THEME_IDS = Object.freeze({
    light: 'halohive-light',
    dark: 'halohive-dark',
} as const);

const themeCache = new Map<string, ThemeRegistration>();
const THEME_REGISTRATION_CACHE_CAP = 8;

function touchCachedRegistration(id: string, registration: ThemeRegistration): ThemeRegistration {
    if (themeCache.has(id)) themeCache.delete(id);
    themeCache.set(id, registration);
    while (themeCache.size > THEME_REGISTRATION_CACHE_CAP) {
        const oldest = themeCache.keys().next().value as string | undefined;
        if (!oldest) break;
        themeCache.delete(oldest);
    }
    return registration;
}

export function resolveHaloHiveTextMateThemeId(params: Readonly<{ isDark: boolean; colors?: HaloHiveThemeColorsLike | null }>): string {
    const type = params.isDark ? 'dark' : 'light';
    if (!params.colors) return params.isDark ? HALOHIVE_TEXTMATE_THEME_IDS.dark : HALOHIVE_TEXTMATE_THEME_IDS.light;
    return buildHaloHiveShikiThemeKey({ type, colors: params.colors as Record<string, unknown> });
}

export function getHaloHiveTextMateThemeRegistration(params: Readonly<{ isDark: boolean; colors?: HaloHiveThemeColorsLike | null }>): ThemeRegistration {
    const id = resolveHaloHiveTextMateThemeId(params);
    const cached = themeCache.get(id);
    if (cached) return touchCachedRegistration(id, cached);

    const theme = params.isDark ? darkTheme : lightTheme;
    const registration = buildHaloHiveShikiTheme({
        id,
        type: params.isDark ? 'dark' : 'light',
        colors: (params.colors ?? theme.colors) as Record<string, unknown>,
    });
    return touchCachedRegistration(id, registration);
}

export function clearHaloHiveTextMateThemeRegistrationCacheForKey(key: string): void {
    themeCache.delete(key);
}
