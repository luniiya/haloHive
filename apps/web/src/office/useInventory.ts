import { useCallback, useEffect, useRef, useState } from "react";

import { parseBags, type Bags } from "./inventoryModel";

const KEY = "halohive.office.inventory";

const read = (): string | null => {
    try {
        return localStorage.getItem(KEY);
    } catch {
        return null;
    }
};

/** Every agent's bag, kept on this device. `latest` is for the draw loop; `change` reports whether anything changed. */
export function useInventory(enabled: boolean) {
    const [bags, setBags] = useState<Bags>(() => (enabled ? parseBags(read()) : {}));
    const latest = useRef(bags);
    const change = useCallback(
        (edit: (bags: Bags) => Bags): boolean => {
            // most calls change nothing; those that do start from storage, which another tab may have written since
            if (!enabled || edit(latest.current) === latest.current) return false;
            const raw = read();
            const before = raw === null ? latest.current : parseBags(raw);
            const next = edit(before);
            latest.current = next;
            setBags(next);
            if (next === before) return false;
            try {
                localStorage.setItem(KEY, JSON.stringify(next));
            } catch {
                // storage full or blocked: the bags last until the page closes
            }
            return true;
        },
        [enabled],
    );
    useEffect(() => {
        if (!enabled) return;
        const onStorage = (e: StorageEvent) => {
            if (e.key !== KEY) return;
            latest.current = parseBags(e.newValue);
            setBags(latest.current);
        };
        window.addEventListener("storage", onStorage);
        return () => window.removeEventListener("storage", onStorage);
    }, [enabled]);
    return { bags, latest, change };
}
