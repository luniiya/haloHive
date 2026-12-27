/** Public read-only links to a session (plain sessions only: the token is the whole secret). */

export type PublicShare = {
    id: string;
    /** Null only for links made before the server kept tokens. */
    token: string | null;
    expiresAt: number | null;
    maxUses: number | null;
    useCount: number;
    isConsentRequired: boolean;
    createdAt: number;
    updatedAt: number;
};

export const EXPIRY_CHOICES = [0, 1, 7, 30] as const;
export type ExpiryDays = (typeof EXPIRY_CHOICES)[number];

const DAY_MS = 24 * 60 * 60 * 1000;

/** 32 random bytes as hex, like the old client. */
export function newShareToken(bytes: (n: number) => Uint8Array = (n) => crypto.getRandomValues(new Uint8Array(n))): string {
    return Array.from(bytes(32), (b) => b.toString(16).padStart(2, "0")).join("");
}

export function shareUrl(origin: string, token: string): string {
    return `${origin.replace(/\/+$/, "")}/share/${encodeURIComponent(token)}`;
}

/** The POST body that creates (or replaces) the link. 0 days means it never expires. */
export function createShareRequest(p: { token: string; days: ExpiryDays; maxUses: number | null; consent: boolean; now: number }) {
    return {
        token: p.token,
        ...(p.days > 0 ? { expiresAt: p.now + p.days * DAY_MS } : {}),
        ...(p.maxUses && p.maxUses > 0 ? { maxUses: Math.floor(p.maxUses) } : {}),
        isConsentRequired: p.consent,
    };
}

/** A link stops working once it expired or ran out of uses. */
export function shareState(s: Pick<PublicShare, "expiresAt" | "maxUses" | "useCount">, now: number): "live" | "expired" | "used-up" {
    if (s.expiresAt !== null && s.expiresAt <= now) return "expired";
    if (s.maxUses !== null && s.useCount >= s.maxUses) return "used-up";
    return "live";
}

/** "3" or "3 / 10". */
export const usesText = (s: Pick<PublicShare, "maxUses" | "useCount">) => (s.maxUses ? `${s.useCount} / ${s.maxUses}` : String(s.useCount));

/** Token from a pasted link or a bare token. */
export function tokenFromPath(pathname: string): string | null {
    const m = /^\/share\/([^/?#]+)/.exec(pathname);
    return m ? decodeURIComponent(m[1]!) : null;
}
