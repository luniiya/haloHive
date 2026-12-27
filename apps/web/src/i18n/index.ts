import { ca } from "./ca";
import { de } from "./de";
import { en, type Messages } from "./en";
import { es } from "./es";
import { fr } from "./fr";
import { it } from "./it";
import { ja } from "./ja";
import { pl } from "./pl";
import { pt } from "./pt";
import { ru } from "./ru";
import { zhHans } from "./zh-Hans";
import { zhHant } from "./zh-Hant";

import { localeTags, readLocale } from "@/sessions/prefsModel";

export type { Messages };
export type MessageKey = keyof Messages;

export const dictionaries = { ca, de, en, es, fr, it, ja, pl, pt, ru, "zh-Hans": zhHans, "zh-Hant": zhHant } as const;
export type Locale = keyof typeof dictionaries;

/** Best match for a list of BCP 47 tags (navigator.languages), falling back to English. */
export function pickLocale(tags: readonly string[]): Locale {
    for (const raw of tags) {
        const tag = raw.toLowerCase();
        if (tag.startsWith("zh")) {
            if (/hant|-tw|-hk|-mo/.test(tag)) return "zh-Hant";
            return "zh-Hans";
        }
        const base = tag.split("-")[0] as Locale;
        if (base in dictionaries) return base;
    }
    return "en";
}

const browserTags = typeof navigator === "undefined" ? [] : (navigator.languages ?? [navigator.language]);
const storedTag = typeof localStorage === "undefined" ? null : readLocale(localStorage);
export const locale: Locale = pickLocale(localeTags(storedTag, browserTags));
const messages: Messages = dictionaries[locale];

export function t(key: MessageKey): string {
    return messages[key] ?? en[key];
}

/** Notice texts from the transcript model are either a message key or raw text. */
export function tMaybe(text: string): string {
    return text in en ? t(text as MessageKey) : text;
}
