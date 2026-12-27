import type { AdminUser, DeviceInfo } from "@/api/admin";

/** Admins first, then active before disabled, then by name. */
export function sortUsers(users: readonly AdminUser[]): AdminUser[] {
    return [...users].sort((a, b) => Number(b.isAdmin) - Number(a.isAdmin) || Number(a.disabledAt != null) - Number(b.disabledAt != null) || a.username.localeCompare(b.username));
}

/** "3d 4h", "5h 12m", "42m". */
export function formatUptime(sec: number): string {
    const m = Math.floor(Math.max(0, sec) / 60);
    const h = Math.floor(m / 60);
    const d = Math.floor(h / 24);
    if (d) return `${d}d ${h % 24}h`;
    if (h) return `${h}h ${m % 60}m`;
    return `${m}m`;
}

/** Short device name from its label or user agent: "Firefox on Linux", "hh CLI". */
/** The label the web app signs in with (`api/auth.ts`). */
const WEB_CLIENT_LABEL = "haloHive web";

export function deviceName(d: Pick<DeviceInfo, "kind" | "label" | "userAgent">): string {
    // every browser signs in with the same generic label, so the user agent says more
    const label = d.label?.trim();
    if (label && label !== WEB_CLIENT_LABEL) return label;
    if (d.kind === "cli") return "hh CLI";
    const ua = d.userAgent ?? "";
    const browser = /Edg\//.test(ua) ? "Edge" : /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : null;
    const os = /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iOS" : /Mac OS X/.test(ua) ? "macOS" : /Windows/.test(ua) ? "Windows" : /Linux/.test(ua) ? "Linux" : null;
    return [browser, os].filter(Boolean).join(" · ") || "Browser";
}
