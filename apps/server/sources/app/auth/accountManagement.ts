import {
    normalizeEmail,
    normalizeUsername,
    type AdminServerInfo,
    type AdminSessionInfo,
    type AdminUser,
    type AuthAccount,
    type AuthSessionInfo,
    type PasswordAuthErrorCode,
} from "@halohive/protocol";

import { db } from "@/storage/db";
import { inTx, type Tx } from "@/storage/inTx";
import { getDbProviderFromEnv, isPrismaErrorCode } from "@/storage/prisma";
import { auth } from "./auth";
import { normalizeAuthSessionKind } from "./authSessionMetadata";
import {
    countOnlineAuthSessions,
    isAuthSessionOnline,
    notifyAuthSessionsRevoked,
    revokeAllAuthSessionsForAccount,
} from "./authSessions";
import { getRegistrationMode, setRegistrationMode, toAuthAccount } from "./passwordAccounts";
import { hashPassword, isAcceptablePassword, verifyPassword } from "./password";

export type ManagementFailure = Readonly<{ ok: false; statusCode: number; error: PasswordAuthErrorCode }>;
type Result<T> = ({ ok: true } & T) | ManagementFailure;

function fail(statusCode: number, error: PasswordAuthErrorCode): ManagementFailure {
    return { ok: false, statusCode, error };
}

const accountSelect = { id: true, username: true, displayName: true, email: true, isAdmin: true } as const;

type SessionRow = {
    id: string;
    kind: string;
    label: string | null;
    userAgent: string | null;
    ip: string | null;
    createdAt: Date;
    lastSeenAt: Date;
};

function toSessionInfo(row: SessionRow, currentAuthSessionId?: string | null): AuthSessionInfo {
    return {
        id: row.id,
        kind: normalizeAuthSessionKind(row.kind),
        label: row.label,
        userAgent: row.userAgent,
        ip: row.ip,
        createdAt: row.createdAt.getTime(),
        lastSeenAt: row.lastSeenAt.getTime(),
        current: currentAuthSessionId ? row.id === currentAuthSessionId : false,
        online: isAuthSessionOnline(row.id),
    };
}

const sessionSelect = { id: true, kind: true, label: true, userAgent: true, ip: true, createdAt: true, lastSeenAt: true } as const;

function liveSessionWhere(accountId?: string) {
    return {
        ...(accountId ? { accountId } : {}),
        revokedAt: null,
        OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
    };
}

// ---------------------------------------------------------------------------------------------
// Self service
// ---------------------------------------------------------------------------------------------

export async function listOwnAuthSessions(params: { accountId: string; currentAuthSessionId?: string | null }): Promise<AuthSessionInfo[]> {
    const rows = await db.authSession.findMany({
        where: liveSessionWhere(params.accountId),
        select: sessionSelect,
        orderBy: { lastSeenAt: "desc" },
    });
    return rows.map((row) => toSessionInfo(row, params.currentAuthSessionId));
}

function normalizeDisplayName(raw: string | null | undefined): string | null | undefined {
    if (raw === undefined) return undefined;
    if (raw === null) return null;
    const trimmed = raw.trim().replace(/\s+/g, " ");
    if (!trimmed) return null;
    return trimmed.slice(0, 64);
}

/** The column(s) a unique-constraint error names, as one string (Prisma reports fields or the index name). */
function uniqueTarget(error: unknown): string {
    const target = (error as { meta?: { target?: unknown } })?.meta?.target;
    return Array.isArray(target) ? target.join(",") : String(target ?? "");
}

async function applyProfileUpdate(
    accountId: string,
    input: { username?: string; displayName?: string | null; email?: string | null },
): Promise<Result<{ account: AuthAccount }>> {
    const data: { username?: string; displayName?: string | null; email?: string | null } = {};
    if (input.username !== undefined) {
        const username = normalizeUsername(input.username);
        if (!username) return fail(400, "invalid-username");
        data.username = username;
    }
    const displayName = normalizeDisplayName(input.displayName);
    if (displayName !== undefined) data.displayName = displayName;
    if (input.email !== undefined) {
        if (input.email === null || !input.email.trim()) data.email = null;
        else {
            const email = normalizeEmail(input.email);
            if (!email) return fail(400, "invalid-email");
            const owner = await db.account.findUnique({ where: { email }, select: { id: true } });
            if (owner && owner.id !== accountId) return fail(409, "email-taken");
            data.email = email;
        }
    }
    try {
        const row = await db.account.update({ where: { id: accountId }, data, select: accountSelect });
        return { ok: true, account: toAuthAccount(row) };
    } catch (error) {
        if (isPrismaErrorCode(error, "P2002")) return fail(409, uniqueTarget(error).includes("email") ? "email-taken" : "username-taken");
        if (isPrismaErrorCode(error, "P2025")) return fail(404, "not-found");
        throw error;
    }
}

export function updateOwnAccount(params: {
    accountId: string;
    username?: string;
    displayName?: string | null;
    email?: string | null;
}): Promise<Result<{ account: AuthAccount }>> {
    return applyProfileUpdate(params.accountId, params);
}

/** Changes the caller's password; by default signs out every other device (keeps the current one). */
export async function changeOwnPassword(params: {
    accountId: string;
    currentAuthSessionId?: string | null;
    currentPassword: string;
    newPassword: string;
    signOutOthers?: boolean;
}): Promise<Result<{ revokedSessionCount: number }>> {
    const row = await db.account.findUnique({ where: { id: params.accountId }, select: { passwordHash: true } });
    if (!row) return fail(404, "not-found");
    if (!(await verifyPassword(params.currentPassword, row.passwordHash))) return fail(400, "invalid-password");
    if (!isAcceptablePassword(params.newPassword)) return fail(400, "weak-password");
    const passwordHash = await hashPassword(params.newPassword);
    await db.account.update({ where: { id: params.accountId }, data: { passwordHash, passwordChangedAt: new Date() } });
    let revoked: string[] = [];
    if (params.signOutOthers !== false) {
        revoked = await revokeAllAuthSessionsForAccount({
            accountId: params.accountId,
            exceptAuthSessionId: params.currentAuthSessionId ?? null,
        });
    }
    return { ok: true, revokedSessionCount: revoked.length };
}

// ---------------------------------------------------------------------------------------------
// Admin
// ---------------------------------------------------------------------------------------------

export async function readAdminFlags(accountId: string): Promise<{ isAdmin: boolean; disabled: boolean } | null> {
    const row = await db.account.findUnique({ where: { id: accountId }, select: { isAdmin: true, disabledAt: true } });
    return row ? { isAdmin: row.isAdmin, disabled: row.disabledAt !== null } : null;
}

async function lockAdminRows(tx: Tx): Promise<void> {
    // SQLite serializes writers already; on Postgres lock the admin rows so two concurrent demotions
    // cannot both observe "another admin exists".
    if (getDbProviderFromEnv(process.env, "postgres") === "postgres") {
        await tx.$queryRawUnsafe(`SELECT "id" FROM "Account" WHERE "isAdmin" = true FOR UPDATE`);
    }
}

async function countOtherEnabledAdmins(tx: Tx, excludeAccountId: string): Promise<number> {
    return await tx.account.count({ where: { isAdmin: true, disabledAt: null, id: { not: excludeAccountId } } });
}

type AccountAggregates = { deviceCount: number; machineCount: number; sessionCount: number; lastSeenAt: number | null };

async function loadAggregates(accountIds: string[]): Promise<Map<string, AccountAggregates>> {
    const out = new Map<string, AccountAggregates>();
    for (const id of accountIds) out.set(id, { deviceCount: 0, machineCount: 0, sessionCount: 0, lastSeenAt: null });
    if (accountIds.length === 0) return out;
    const [devices, machines, sessions] = await Promise.all([
        db.authSession.groupBy({
            by: ["accountId"],
            where: { accountId: { in: accountIds }, ...liveSessionWhere() },
            _count: { _all: true },
            _max: { lastSeenAt: true },
        }),
        db.machine.groupBy({ by: ["accountId"], where: { accountId: { in: accountIds } }, _count: { _all: true } }),
        db.session.groupBy({ by: ["accountId"], where: { accountId: { in: accountIds } }, _count: { _all: true } }),
    ]);
    for (const d of devices) {
        const agg = out.get(d.accountId)!;
        agg.deviceCount = d._count._all;
        agg.lastSeenAt = d._max.lastSeenAt ? d._max.lastSeenAt.getTime() : null;
    }
    for (const m of machines) out.get(m.accountId)!.machineCount = m._count._all;
    for (const s of sessions) out.get(s.accountId)!.sessionCount = s._count._all;
    return out;
}

const adminUserSelect = { ...accountSelect, disabledAt: true, createdAt: true } as const;
type AdminUserRow = {
    id: string;
    username: string | null;
    displayName: string | null;
    isAdmin: boolean;
    disabledAt: Date | null;
    createdAt: Date;
};

function toAdminUser(row: AdminUserRow, agg: AccountAggregates): AdminUser {
    return {
        ...toAuthAccount(row),
        disabledAt: row.disabledAt ? row.disabledAt.getTime() : null,
        createdAt: row.createdAt.getTime(),
        ...agg,
    };
}

/** Only password-capable accounts (legacy key accounts without a username are hidden). */
export async function adminListUsers(): Promise<AdminUser[]> {
    const rows = await db.account.findMany({
        where: { username: { not: null } },
        select: adminUserSelect,
        orderBy: { createdAt: "asc" },
    });
    const aggs = await loadAggregates(rows.map((r) => r.id));
    return rows.map((row) => toAdminUser(row, aggs.get(row.id)!));
}

export async function adminGetUser(accountId: string): Promise<{ user: AdminUser; devices: AuthSessionInfo[] } | null> {
    const row = await db.account.findUnique({ where: { id: accountId }, select: adminUserSelect });
    if (!row) return null;
    const aggs = await loadAggregates([row.id]);
    const devices = await listOwnAuthSessions({ accountId });
    return { user: toAdminUser(row, aggs.get(row.id)!), devices };
}

export async function adminUpdateUser(params: {
    actorId: string;
    accountId: string;
    isAdmin?: boolean;
    disabled?: boolean;
    username?: string;
    displayName?: string | null;
}): Promise<Result<{ user: AdminUser }>> {
    const isSelf = params.actorId === params.accountId;
    if (isSelf && (params.isAdmin === false || params.disabled === true)) return fail(400, "self-action");

    let revokeAll = false;
    if (params.isAdmin !== undefined || params.disabled !== undefined) {
        const outcome = await inTx(async (tx): Promise<ManagementFailure | { ok: true; revokeAll: boolean }> => {
            await lockAdminRows(tx);
            const target = await tx.account.findUnique({
                where: { id: params.accountId },
                select: { isAdmin: true, disabledAt: true },
            });
            if (!target) return fail(404, "not-found");
            const losesEnabledAdmin =
                target.isAdmin && target.disabledAt === null && (params.isAdmin === false || params.disabled === true);
            if (losesEnabledAdmin && (await countOtherEnabledAdmins(tx, params.accountId)) === 0) {
                return fail(409, "last-admin");
            }
            const data: { isAdmin?: boolean; disabledAt?: Date | null } = {};
            if (params.isAdmin !== undefined) data.isAdmin = params.isAdmin;
            let disabling = false;
            if (params.disabled === true && target.disabledAt === null) {
                data.disabledAt = new Date();
                disabling = true;
            } else if (params.disabled === false) {
                data.disabledAt = null;
            }
            await tx.account.update({ where: { id: params.accountId }, data });
            return { ok: true, revokeAll: disabling };
        });
        if (!outcome.ok) return outcome;
        revokeAll = outcome.revokeAll;
    }

    if (params.username !== undefined || params.displayName !== undefined) {
        const updated = await applyProfileUpdate(params.accountId, params);
        if (!updated.ok) return updated;
    }

    if (revokeAll) {
        await revokeAllAuthSessionsForAccount({ accountId: params.accountId });
        auth.invalidateUserTokens(params.accountId);
    }

    const detail = await adminGetUser(params.accountId);
    if (!detail) return fail(404, "not-found");
    return { ok: true, user: detail.user };
}

export async function adminCreateUser(params: {
    username: unknown;
    password: unknown;
    isAdmin?: boolean;
}): Promise<Result<{ user: AdminUser }>> {
    const { createPasswordAccount } = await import("./passwordAccounts");
    const created = await createPasswordAccount(params);
    if (!created.ok) return created;
    const detail = await adminGetUser(created.account.id);
    return { ok: true, user: detail!.user };
}

/** Sets a new password and revokes all of that user's sessions in the same transaction. */
export async function adminResetPassword(params: { accountId: string; password: unknown }): Promise<Result<{ revokedSessionCount: number }>> {
    if (!isAcceptablePassword(params.password)) return fail(400, "weak-password");
    const passwordHash = await hashPassword(params.password);
    const outcome = await inTx(async (tx) => {
        const exists = await tx.account.findUnique({ where: { id: params.accountId }, select: { id: true } });
        if (!exists) return null;
        await tx.account.update({ where: { id: params.accountId }, data: { passwordHash, passwordChangedAt: new Date() } });
        const live = await tx.authSession.findMany({ where: { accountId: params.accountId, revokedAt: null }, select: { id: true } });
        await tx.authSession.updateMany({ where: { accountId: params.accountId, revokedAt: null }, data: { revokedAt: new Date() } });
        return live.map((s) => s.id);
    });
    if (!outcome) return fail(404, "not-found");
    notifyAuthSessionsRevoked(outcome);
    return { ok: true, revokedSessionCount: outcome.length };
}

/**
 * Deletes a user. Refuses self-delete from the admin area and removing the last enabled admin.
 * Note: until migrations are squashed with Account cascades (plan step 12), users who own agent
 * sessions / machines / artifacts cannot be deleted (FK error -> 409 "not-found" is not used; we
 * surface the Prisma error as a 500). Disable them instead.
 */
export async function adminDeleteUser(params: { actorId: string; accountId: string }): Promise<Result<object>> {
    if (params.actorId === params.accountId) return fail(400, "self-action");
    const outcome = await inTx(async (tx): Promise<ManagementFailure | { ok: true; ids: string[] }> => {
        await lockAdminRows(tx);
        const target = await tx.account.findUnique({ where: { id: params.accountId }, select: { isAdmin: true, disabledAt: true } });
        if (!target) return fail(404, "not-found");
        if (target.isAdmin && target.disabledAt === null && (await countOtherEnabledAdmins(tx, params.accountId)) === 0) {
            return fail(409, "last-admin");
        }
        const live = await tx.authSession.findMany({ where: { accountId: params.accountId, revokedAt: null }, select: { id: true } });
        await tx.account.delete({ where: { id: params.accountId } });
        return { ok: true, ids: live.map((s) => s.id) };
    });
    if (!outcome.ok) return outcome;
    notifyAuthSessionsRevoked(outcome.ids);
    auth.invalidateUserTokens(params.accountId);
    return { ok: true };
}

export async function adminListSessions(params: { accountId?: string; currentAuthSessionId?: string | null }): Promise<AdminSessionInfo[]> {
    const rows = await db.authSession.findMany({
        where: liveSessionWhere(params.accountId),
        select: { ...sessionSelect, accountId: true, account: { select: { username: true } } },
        orderBy: { lastSeenAt: "desc" },
    });
    return rows.map((row) => ({
        ...toSessionInfo(row, params.currentAuthSessionId),
        accountId: row.accountId,
        username: row.account.username ?? "",
    }));
}

export async function adminGetSettings(): Promise<{ registrationOpen: boolean }> {
    return { registrationOpen: (await getRegistrationMode()) === "open" };
}

export async function adminUpdateSettings(params: { registrationOpen?: boolean }): Promise<{ registrationOpen: boolean }> {
    if (params.registrationOpen !== undefined) {
        await setRegistrationMode(params.registrationOpen ? "open" : "closed");
    }
    return await adminGetSettings();
}

const processStartedAt = Date.now();

export async function adminServerInfo(params: { version: string }): Promise<AdminServerInfo> {
    const [users, admins, machines, agentSessions] = await Promise.all([
        db.account.count({ where: { username: { not: null } } }),
        db.account.count({ where: { isAdmin: true, disabledAt: null } }),
        db.machine.count(),
        db.session.count(),
    ]);
    return {
        version: params.version,
        startedAt: processStartedAt,
        uptimeSec: Math.floor((Date.now() - processStartedAt) / 1000),
        dbEngine: getDbProviderFromEnv(process.env, "postgres"),
        counts: { users, admins, machines, agentSessions, onlineDevices: countOnlineAuthSessions() },
    };
}
