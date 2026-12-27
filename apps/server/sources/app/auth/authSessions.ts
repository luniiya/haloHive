import { db } from "@/storage/db";
import { auth } from "./auth";

type AuthSessionRevocationListener = (authSessionIds: readonly string[]) => void;

const revocationListeners = new Set<AuthSessionRevocationListener>();

/** Socket layer subscribes here to disconnect sockets bound to revoked auth sessions. */
export function onAuthSessionsRevoked(listener: AuthSessionRevocationListener): () => void {
    revocationListeners.add(listener);
    return () => revocationListeners.delete(listener);
}

function notifyRevoked(ids: readonly string[]): void {
    if (ids.length === 0) return;
    for (const id of ids) auth.invalidateAuthSession(id);
    for (const listener of revocationListeners) {
        try {
            listener(ids);
        } catch {
            // listeners must not break revocation
        }
    }
}

/** Revokes one session. Returns false when it does not exist, belongs to someone else, or is already revoked. */
export async function revokeAuthSession(params: { authSessionId: string; accountId?: string }): Promise<boolean> {
    const result = await db.authSession.updateMany({
        where: {
            id: params.authSessionId,
            revokedAt: null,
            ...(params.accountId ? { accountId: params.accountId } : {}),
        },
        data: { revokedAt: new Date() },
    });
    if (result.count > 0) notifyRevoked([params.authSessionId]);
    return result.count > 0;
}

/** Revokes every live session of an account, optionally keeping one (the caller's own). */
export async function revokeAllAuthSessionsForAccount(params: {
    accountId: string;
    exceptAuthSessionId?: string | null;
}): Promise<string[]> {
    const where = {
        accountId: params.accountId,
        revokedAt: null,
        ...(params.exceptAuthSessionId ? { id: { not: params.exceptAuthSessionId } } : {}),
    };
    const rows = await db.authSession.findMany({ where, select: { id: true } });
    if (rows.length === 0) return [];
    const ids = rows.map((r) => r.id);
    await db.authSession.updateMany({ where: { id: { in: ids }, revokedAt: null }, data: { revokedAt: new Date() } });
    notifyRevoked(ids);
    return ids;
}

/** For callers that revoked rows inside their own transaction. */
export function notifyAuthSessionsRevoked(ids: readonly string[]): void {
    notifyRevoked(ids);
}

// Live socket tracking (this process only; good enough for "online" badges).
const onlineSocketCounts = new Map<string, number>();

export function authSessionSocketRoom(authSessionId: string): string {
    return `auth-session:${authSessionId}`;
}

export function markAuthSessionSocketConnected(authSessionId: string): void {
    onlineSocketCounts.set(authSessionId, (onlineSocketCounts.get(authSessionId) ?? 0) + 1);
}

export function markAuthSessionSocketDisconnected(authSessionId: string): void {
    const next = (onlineSocketCounts.get(authSessionId) ?? 0) - 1;
    if (next > 0) onlineSocketCounts.set(authSessionId, next);
    else onlineSocketCounts.delete(authSessionId);
}

export function isAuthSessionOnline(authSessionId: string): boolean {
    return (onlineSocketCounts.get(authSessionId) ?? 0) > 0;
}

export function countOnlineAuthSessions(): number {
    return onlineSocketCounts.size;
}
