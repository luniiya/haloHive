// The office's account settings: whether it shows where no conversation is open, and which style it uses.

import type { AccountSettings } from "@/api/settings";
import { parseLayout } from "./editorModel";
import { defaultLayout, type Layout } from "./officeModel";

export const OFFICE_ON_KEY = "officeEnabled";
export const OFFICE_STYLE_KEY = "officeStyle";

/** On unless turned off. */
export const officeEnabled = (s: AccountSettings) => s[OFFICE_ON_KEY] !== false;
export const withOfficeEnabled = (s: AccountSettings, on: boolean): AccountSettings => ({ ...s, [OFFICE_ON_KEY]: on });

export const officeStyleId = (s: AccountSettings): string | null => (typeof s[OFFICE_STYLE_KEY] === "string" ? (s[OFFICE_STYLE_KEY] as string) : null);
export const withOfficeStyle = (s: AccountSettings, id: string): AccountSettings => ({ ...s, [OFFICE_STYLE_KEY]: id });

export const OFFICE_LAYOUT_KEY = "officeLayout";

/** The user's own office. Until they edit it, their office pack's room or the default one. */
export const officeLayout = (s: AccountSettings, packLayout?: Layout | null): Layout => parseLayout(s[OFFICE_LAYOUT_KEY]) ?? packLayout ?? defaultLayout();
/** Saves a layout; null goes back to the default office. */
export const withOfficeLayout = (s: AccountSettings, l: Layout | null): AccountSettings => {
    const { [OFFICE_LAYOUT_KEY]: _, ...rest } = s;
    return l ? { ...rest, [OFFICE_LAYOUT_KEY]: l } : rest;
};
