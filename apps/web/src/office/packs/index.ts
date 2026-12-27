// The app's office packs. Every file in ./offices is one pack (its default export) and registers itself by being
// there; imported JSON packs follow, and code can add more at any time with `registerOfficePack`.

import { useSyncExternalStore } from "react";

import { t } from "@/i18n";
import pastel from "./offices/pastel";
import { importPack, loadImportedPacks, removeImportedPack } from "./packStore";
import { OfficePackRegistry } from "./registry";
import { resolveOffice } from "./resolve";
import type { OfficePack, ResolvedOffice } from "./types";

export type { CatalogExtension, OfficePack, OfficePalette, SpriteContext, SpriteRenderer } from "./types";

export const officePacks = new OfficePackRegistry(pastel);
for (const { default: pack } of Object.values(import.meta.glob<{ default: OfficePack }>("./offices/*.ts", { eager: true }))) if (pack !== pastel) officePacks.register(pack);
loadImportedPacks(officePacks);

export const registerOfficePack = (pack: OfficePack, options?: { replace?: boolean }) => officePacks.register(pack, options);
export const unregisterOfficePack = (id: string) => officePacks.unregister(id);
export const getOfficePack = (id: string | null | undefined) => officePacks.get(id);
export const listOfficePacks = () => officePacks.list();
export const subscribeOfficePacks = (listener: () => void) => officePacks.subscribe(listener);

/** What to draw for a saved office id. */
export const officeFor = (id: string | null | undefined): ResolvedOffice => resolveOffice(officePacks, id);

export const importOfficePack = (text: string) => importPack(officePacks, text);
export const removeOfficePack = (id: string) => removeImportedPack(officePacks, id);

export const packName = (pack: OfficePack): string => (pack.nameKey ? t(pack.nameKey) : pack.name);

/** All packs, kept up to date as they come and go. */
export const useOfficePacks = () => useSyncExternalStore(officePacks.subscribe, officePacks.list, officePacks.list);
