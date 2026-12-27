// The list of office packs. Any number can be registered, at start or while the app runs; views subscribe to it.

import type { OfficePack, RootPack } from "./types";

export const PACK_ID = /^[a-z0-9][a-z0-9-]{0,47}$/;

export class OfficePackRegistry {
    private packs = new Map<string, OfficePack>();
    private listeners = new Set<() => void>();
    private snapshot: readonly OfficePack[] = [];

    /** `fallback` is the office for unknown ids and what other packs build on. It is always there. */
    constructor(readonly fallback: RootPack) {
        this.register(fallback);
    }

    /** Adds a pack and returns a function that takes it out again. Throws when its id (or an alias) is taken. */
    register(pack: OfficePack, { replace = false }: { replace?: boolean } = {}): () => void {
        for (const id of [pack.id, ...(pack.aliases ?? [])]) {
            const owner = this.get(id);
            if (owner && !(replace && owner.id === pack.id && owner !== this.fallback)) throw new Error(`office pack: "${id}" is already registered`);
        }
        if (!PACK_ID.test(pack.id)) throw new Error(`office pack: "${pack.id}" is not a valid id (lowercase letters, digits and dashes)`);
        this.packs.set(pack.id, pack);
        this.changed();
        return () => {
            if (this.packs.get(pack.id) === pack) this.unregister(pack.id);
        };
    }

    /** Takes a pack out. False when there is none, or it is the fallback. */
    unregister(id: string): boolean {
        if (id === this.fallback.id || !this.packs.delete(id)) return false;
        this.changed();
        return true;
    }

    /** The pack with this id or alias. */
    get(id: string | null | undefined): OfficePack | undefined {
        if (!id) return undefined;
        return this.packs.get(id) ?? this.snapshot.find((p) => p.aliases?.includes(id));
    }

    /** Every pack in the order they were registered. The same array until something changes. */
    list = (): readonly OfficePack[] => this.snapshot;

    subscribe = (listener: () => void): (() => void) => {
        this.listeners.add(listener);
        return () => void this.listeners.delete(listener);
    };

    private changed() {
        this.snapshot = [...this.packs.values()];
        this.listeners.forEach((l) => l());
    }
}
