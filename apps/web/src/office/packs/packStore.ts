// Office packs the user imported: kept in this browser's storage and registered again on the next visit.

import { loadSprite } from "./dressKit";
import { packFile, readPack, readPackText } from "./packFileModel";
import type { OfficePackRegistry } from "./registry";
import type { OfficePack } from "./types";

export const PACKS_KEY = "halohive.office.packs";

export type PackStorage = Pick<Storage, "getItem" | "setItem">;
/** `reason` "storage": the pack is fine, but the browser would not keep it. */
export type ImportResult = { ok: true; pack: OfficePack } | { ok: false; reason: "invalid" | "storage"; errors: string[] };

const browserStorage = (): PackStorage | null => {
    try {
        return globalThis.localStorage ?? null;
    } catch {
        return null; // blocked by the browser
    }
};

const idOf = (raw: unknown) => (raw as { id?: unknown } | null)?.id;

/** Read again before every write, so two open tabs don't undo each other's packs. */
function readStored(storage: PackStorage | null): unknown[] {
    try {
        const list: unknown = JSON.parse(storage?.getItem(PACKS_KEY) ?? "[]");
        return Array.isArray(list) ? list : [];
    } catch {
        return [];
    }
}

const imported = new WeakSet<OfficePack>();
/** Whether a pack came from a file (and so can be removed). */
export const isImported = (pack: OfficePack): boolean => imported.has(pack);

function add(registry: OfficePackRegistry, pack: OfficePack) {
    const old = registry.get(pack.id);
    if (old && !isImported(old)) throw new Error(`id: "${pack.id}" belongs to an office that is already installed`);
    registry.register(pack, { replace: true });
    imported.add(pack);
}

/** Registers the packs from earlier visits. A broken one is skipped, never in the way of the others. */
export function loadImportedPacks(registry: OfficePackRegistry, storage: PackStorage | null = browserStorage()): void {
    for (const raw of readStored(storage)) {
        try {
            const read = readPack(raw);
            if (!read.ok) throw new Error(read.errors.join("; "));
            add(registry, read.pack);
        } catch (error) {
            console.warn("office pack: skipped an imported pack:", error);
        }
    }
}

/** Checks a pack file, stores it and registers it. Importing an id again replaces the earlier import. */
export async function importPack(registry: OfficePackRegistry, text: string, storage: PackStorage | null = browserStorage(), checkImage: (src: string) => Promise<unknown> = loadSprite): Promise<ImportResult> {
    const read = readPackText(text);
    if (!read.ok) return { ...read, reason: "invalid" };
    const { pack } = read;
    const errors: string[] = [];
    const old = registry.get(pack.id);
    if (old && !isImported(old)) errors.push(`id: "${pack.id}" belongs to an office that is already installed`);
    if (pack.base && !registry.get(pack.base)) errors.push(`base: there is no office pack "${pack.base}" here`);
    const images: [string, unknown][] = [...Object.entries(pack.sprites ?? {}).map(([key, src]): [string, unknown] => [`sprites["${key}"]`, src]), ...(pack.catalogExtensions ?? []).map((e, i): [string, unknown] => [`catalogExtensions[${i}].sprite`, e.sprite])];
    await Promise.all(images.map(([path, src]) => checkImage(src as string).catch((e: unknown) => errors.push(`${path}: ${e instanceof Error && e.message.startsWith("must") ? e.message : "is not a readable image"}`))));
    if (errors.length) return { ok: false, reason: "invalid", errors };
    try {
        if (!storage) throw new Error("no storage");
        storage.setItem(PACKS_KEY, JSON.stringify([...readStored(storage).filter((raw) => idOf(raw) !== pack.id), packFile(pack)]));
    } catch {
        return { ok: false, reason: "storage", errors: [] };
    }
    add(registry, pack);
    return { ok: true, pack };
}

/** Forgets an imported pack. False for packs that did not come from a file. */
export function removeImportedPack(registry: OfficePackRegistry, id: string, storage: PackStorage | null = browserStorage()): boolean {
    const pack = registry.get(id);
    if (!pack || !isImported(pack)) return false;
    try {
        storage?.setItem(PACKS_KEY, JSON.stringify(readStored(storage).filter((raw) => idOf(raw) !== pack.id)));
    } catch {
        return false;
    }
    return registry.unregister(pack.id);
}
