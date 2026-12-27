export type AuthSessionKind = "web" | "cli";

export type AuthSessionMetadataInput = Readonly<{
    kind?: string | null;
    label?: string | null;
    userAgent?: string | null;
    ip?: string | null;
}>;

function clip(value: string | null | undefined, max: number): string | null {
    if (typeof value !== "string") return null;
    const trimmed = value.trim();
    if (!trimmed) return null;
    return trimmed.length > max ? trimmed.slice(0, max) : trimmed;
}

export function normalizeAuthSessionKind(kind: unknown): AuthSessionKind {
    return kind === "cli" ? "cli" : "web";
}

export function normalizeAuthSessionMetadata(input: AuthSessionMetadataInput): {
    kind: AuthSessionKind;
    label: string | null;
    userAgent: string | null;
    ip: string | null;
} {
    return {
        kind: normalizeAuthSessionKind(input.kind),
        label: clip(input.label, 120),
        userAgent: clip(input.userAgent, 512),
        ip: clip(input.ip, 64),
    };
}

/** Short human label from a browser user agent ("Firefox on Linux"). */
export function describeUserAgent(userAgent: string | null | undefined): string | null {
    if (typeof userAgent !== "string" || !userAgent.trim()) return null;
    const ua = userAgent;
    const browser = /Edg\//.test(ua)
        ? "Edge"
        : /Firefox\//.test(ua)
            ? "Firefox"
            : /Chrome\//.test(ua)
                ? "Chrome"
                : /Safari\//.test(ua)
                    ? "Safari"
                    : null;
    const os = /Android/.test(ua)
        ? "Android"
        : /iPhone|iPad|iPod/.test(ua)
            ? "iOS"
            : /Mac OS X|Macintosh/.test(ua)
                ? "macOS"
                : /Windows/.test(ua)
                    ? "Windows"
                    : /Linux/.test(ua)
                        ? "Linux"
                        : null;
    if (browser && os) return `${browser} on ${os}`;
    return browser ?? os;
}
