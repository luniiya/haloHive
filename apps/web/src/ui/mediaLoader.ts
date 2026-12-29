import { createContext, useContext, useEffect, useState } from "react";

type MediaFile = { path: string; name: string; mimeType: string };

/** Loads a session media file (a path in the session folder) as a data URL. Missing on shared views. */
export type MediaLoader = (file: MediaFile) => Promise<string>;
export const SessionMediaLoader = createContext<MediaLoader | null>(null);

/** A loader that reads files through the session's machine, caching images by path. */
export function sessionMediaLoader(read: (path: string) => Promise<string>): MediaLoader {
    const cache = new Map<string, Promise<string>>();
    return (file) => {
        // Avoid retaining large recordings for the lifetime of the session.
        if (/^(audio|video)\//.test(file.mimeType)) {
            return read(file.path).then(b64 => `data:${file.mimeType};base64,${b64}`);
        }
        let p = cache.get(file.path);
        if (!p) {
            p = read(file.path).then((b64) => `data:${file.mimeType};base64,${b64}`);
            p.catch(() => cache.delete(file.path));
            cache.set(file.path, p);
        }
        return p;
    };
}

export type MediaState = { src: string } | { failed: unknown } | null;

/** The file's data URL once loaded; `attempt` bumps retry a failed load. */
export function useMedia(file: MediaFile, attempt: number): MediaState {
    const load = useContext(SessionMediaLoader);
    const [state, setState] = useState<MediaState>(null);
    useEffect(() => {
        if (!load) return;
        let live = true;
        setState(null);
        load(file).then(
            (src) => live && setState({ src }),
            (failed: unknown) => live && setState({ failed }),
        );
        return () => {
            live = false;
        };
        // the item is rebuilt on every transcript update; only its path matters
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [load, file.path, attempt]);
    return state;
}
