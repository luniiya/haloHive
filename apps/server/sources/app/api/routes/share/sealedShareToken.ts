import { decryptString, encryptString } from "@/modules/encrypt";

/** Public link tokens are also kept sealed with the server key, so the owner can copy the link again. */
const tokenPath = (kind: "public_hive_share" | "public_session_share", id: string) => ["storage", kind, id, "v1"];

export function sealShareToken(kind: Parameters<typeof tokenPath>[0], id: string, token: string) {
    return encryptString(tokenPath(kind, id), token);
}

/** Null for links made before tokens were kept, or if the server key changed. */
export function openShareToken(kind: Parameters<typeof tokenPath>[0], id: string, sealed: Uint8Array | null): string | null {
    if (!sealed) return null;
    try {
        return decryptString(tokenPath(kind, id), new Uint8Array(sealed));
    } catch {
        return null;
    }
}
