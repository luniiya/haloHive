import { isTimeout } from "@/sessions/sendModel";

/** Only retry transport failures and temporary HTTP errors. */
export function isTransient(error: unknown): boolean {
    const e = error as { status?: number; name?: string; message?: unknown; code?: unknown } | null;
    const message = typeof e?.message === "string" ? e.message : "";
    if (typeof e?.status === "number") return [408, 502, 503, 504].includes(e.status);
    if (e?.name === "AbortError" || e?.name === "TimeoutError" || isTimeout(error)) return true;
    if (/failed to fetch|networkerror|load failed|network request failed|connect_error/i.test(message)) return true;
    return e?.code === "offline" || message === "offline" || /socket has been disconnected|transport (close|error)|xhr poll error/i.test(message);
}

/** Callers must reuse the same request identity across attempts. */
export async function retryTransient<T>(call: () => Promise<T>, delays: readonly number[] = [600, 1500, 3000]): Promise<T> {
    for (let i = 0; ; i++) {
        try {
            return await call();
        } catch (e) {
            const delayMs = delays[i];
            if (delayMs === undefined || !isTransient(e)) throw e;
            await new Promise((r) => setTimeout(r, delayMs));
        }
    }
}
