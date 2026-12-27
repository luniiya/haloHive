import { createHmac, hkdfSync, timingSafeEqual } from "node:crypto";

/**
 * Compact HS256 JWT `{ sub: accountId, sid: authSessionId, iat }`. The signature only proves the server
 * minted it; validity is decided by the AuthSession row (see authSessions.ts). Kept JWT-shaped so the UI
 * and CLI can keep reading `sub` without a server round trip.
 */

export type SessionTokenClaims = Readonly<{ sub: string; sid: string; iat: number }>;

const HEADER_B64 = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");

export function deriveSessionTokenKey(masterSecret: string): Buffer {
    if (!masterSecret) throw new Error("master secret is required");
    return Buffer.from(
        hkdfSync("sha256", Buffer.from(masterSecret, "utf8"), Buffer.from("halohive-auth-session-token"), Buffer.from("hs256-v1"), 32),
    );
}

function sign(key: Buffer, signingInput: string): Buffer {
    return createHmac("sha256", key).update(signingInput).digest();
}

export function signSessionToken(claims: SessionTokenClaims, key: Buffer): string {
    const payload = Buffer.from(JSON.stringify({ sub: claims.sub, sid: claims.sid, iat: claims.iat })).toString("base64url");
    const signingInput = `${HEADER_B64}.${payload}`;
    return `${signingInput}.${sign(key, signingInput).toString("base64url")}`;
}

export function verifySessionTokenSignature(token: string, key: Buffer): SessionTokenClaims | null {
    if (typeof token !== "string" || token.length > 4096) return null;
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const [header, payload, signature] = parts;
    if (header !== HEADER_B64) return null;
    const expected = sign(key, `${header}.${payload}`);
    let provided: Buffer;
    try {
        provided = Buffer.from(signature, "base64url");
    } catch {
        return null;
    }
    if (provided.length !== expected.length || !timingSafeEqual(provided, expected)) return null;
    let parsed: unknown;
    try {
        parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    } catch {
        return null;
    }
    if (!parsed || typeof parsed !== "object") return null;
    const { sub, sid, iat } = parsed as Record<string, unknown>;
    if (typeof sub !== "string" || !sub || typeof sid !== "string" || !sid || typeof iat !== "number") return null;
    return { sub, sid, iat };
}
