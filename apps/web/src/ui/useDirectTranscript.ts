import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { directMessages, type DirectItem, type DirectLink } from "@/sessions/directModel";
import { directPage, directReadAfter } from "@/store/store";

const POLL_MS = 3_000;

/** The provider transcript of a direct session: newest page first, older pages on demand, new items polled while visible. */
export function useDirectTranscript(link: DirectLink | null, before?: number) {
    const [items, setItems] = useState<DirectItem[]>([]);
    const [loaded, setLoaded] = useState(false);
    const [older, setOlder] = useState<string | null>(null);
    const [loadingOlder, setLoadingOlder] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const tail = useRef<string | null>(null);
    const key = link ? `${link.machineId}:${link.providerId}:${link.remoteSessionId}` : null;

    useEffect(() => {
        if (!link) return;
        let live = true;
        let timer: ReturnType<typeof setTimeout> | undefined;
        setItems([]);
        setLoaded(false);
        setError(null);
        tail.current = null;

        const poll = async () => {
            if (!live) return;
            if (tail.current && document.visibilityState === "visible") {
                try {
                    const r = await directReadAfter(link, tail.current);
                    if (!live) return;
                    if (r.items.length) setItems((cur) => [...cur, ...r.items]);
                    if (r.nextCursor) tail.current = r.nextCursor;
                } catch {
                    // machine offline for a moment: try again next tick
                }
            }
            if (live) timer = setTimeout(() => void poll(), POLL_MS);
        };

        void directPage(link)
            .then((p) => {
                if (!live) return;
                setItems(p.items);
                setOlder(p.hasMore && p.nextCursor ? p.nextCursor : null);
                tail.current = p.tailCursor ?? null;
                setLoaded(true);
                if (before === undefined) void poll();
            })
            .catch((e: unknown) => {
                if (!live) return;
                setError(e instanceof Error ? e.message : "failed");
                setLoaded(true);
            });
        return () => {
            live = false;
            clearTimeout(timer);
        };
        // the key covers every field of the link
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [key, before]);

    const loadOlder = useCallback(async () => {
        if (!link || !older || loadingOlder) return;
        setLoadingOlder(true);
        try {
            const p = await directPage(link, older);
            setItems((cur) => [...p.items, ...cur]);
            setOlder(p.hasMore && p.nextCursor ? p.nextCursor : null);
        } catch {
            // keep the button; the next tap retries
        } finally {
            setLoadingOlder(false);
        }
    }, [link, older, loadingOlder]);

    const messages = useMemo(() => directMessages(before === undefined ? items : items.filter((it) => it.createdAtMs < before)), [items, before]);
    return { messages, loaded, hasOlder: older !== null, loadingOlder, loadOlder, error };
}
