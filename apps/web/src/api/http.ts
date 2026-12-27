const TOKEN_KEY = "halohive.token";

export function readToken(): string | null {
    try {
        return localStorage.getItem(TOKEN_KEY);
    } catch {
        return null;
    }
}

export function writeToken(token: string | null): void {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
}

export class ApiError extends Error {
    constructor(
        readonly status: number,
        readonly code: string,
    ) {
        super(`${status} ${code}`);
    }
}

type Listener = () => void;
const unauthorizedListeners = new Set<Listener>();

/** Called when the server rejects the stored token, so the app can drop back to login. */
export function onUnauthorized(listener: Listener): () => void {
    unauthorizedListeners.add(listener);
    return () => unauthorizedListeners.delete(listener);
}

export async function api<T>(path: string, init: { method?: string; body?: unknown; auth?: boolean; headers?: Record<string, string> } = {}): Promise<T> {
    const headers: Record<string, string> = { ...init.headers };
    const token = init.auth === false ? null : readToken();
    if (token) headers.authorization = `Bearer ${token}`;
    if (init.body !== undefined) headers["content-type"] = "application/json";

    const res = await fetch(path, {
        method: init.method ?? (init.body === undefined ? "GET" : "POST"),
        headers,
        body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });

    if (!res.ok) {
        let code = res.statusText;
        try {
            const data = (await res.json()) as { error?: unknown };
            if (typeof data.error === "string") code = data.error;
        } catch {
            // not JSON
        }
        if (res.status === 401 && token) unauthorizedListeners.forEach((l) => l());
        throw new ApiError(res.status, code);
    }
    return (await res.json()) as T;
}
