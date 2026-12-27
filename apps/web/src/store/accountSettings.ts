import { useEffect, useSyncExternalStore } from "react";

import { readToken } from "@/api/http";
import { settingsApi, type AccountSettings } from "@/api/settings";

/**
 * One shared copy of the synced account settings, so screens (settings page, composer, new session)
 * read the same values. Tied to the token that loaded it: signing in as someone else starts fresh.
 */
type Snapshot = { settings: AccountSettings | null; error: boolean };

let snap: Snapshot = { settings: null, error: false };
let owner: string | null = null;
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();

function set(next: Partial<Snapshot>) {
    snap = { ...snap, ...next };
    listeners.forEach((l) => l());
}

function ensureOwner() {
    const token = readToken();
    if (token === owner) return;
    owner = token;
    loading = null;
    snap = { settings: null, error: false };
}

export function loadAccountSettings(force = false): Promise<void> {
    ensureOwner();
    if (loading && !force) return loading;
    const token = owner;
    loading = settingsApi
        .get()
        .then((r) => {
            if (owner === token) set({ settings: r.settings, error: false });
        })
        .catch(() => {
            loading = null;
            if (owner === token) set({ error: true });
        });
    return loading;
}

/** Optimistic: shows the change at once, writes it with the version-checked update, reloads on failure. */
export async function saveAccountSettings(change: (s: AccountSettings) => AccountSettings): Promise<void> {
    ensureOwner();
    if (!snap.settings) return;
    set({ settings: change(snap.settings), error: false });
    try {
        const res = await settingsApi.update(change);
        set({ settings: res.settings });
    } catch {
        set({ error: true });
        void loadAccountSettings(true).then(() => set({ error: true }));
    }
}

/** The settings as last loaded (loads them first if needed); {} when they can't be read. */
export async function currentAccountSettings(): Promise<AccountSettings> {
    ensureOwner();
    if (!snap.settings) await loadAccountSettings();
    return snap.settings ?? {};
}

const subscribe = (l: () => void) => {
    listeners.add(l);
    return () => listeners.delete(l);
};

export function useAccountSettings(load = true) {
    ensureOwner();
    const current = useSyncExternalStore(subscribe, () => snap);
    useEffect(() => {
        if (load) void loadAccountSettings();
    }, [load]);
    return { settings: current.settings, error: current.error, save: saveAccountSettings };
}
