import { normalizeUsername, type AuthAccount, type PasswordAuthErrorCode, type RegistrationMode } from "@halohive/protocol";

import { db } from "@/storage/db";
import { inTx } from "@/storage/inTx";
import { isPrismaErrorCode } from "@/storage/prisma";
import { auth } from "./auth";
import { describeUserAgent, type AuthSessionMetadataInput } from "./authSessionMetadata";
import { hashPassword, isAcceptablePassword, needsRehash, verifyAgainstDummyHash, verifyPassword } from "./password";

export const SERVER_SETTING_SETUP = "setup";
export const SERVER_SETTING_REGISTRATION = "registration";

/**
 * No end-to-end encryption: password and device sign-ins carry no client key material, so their
 * accounts are plain. The server seals plain account settings at rest with its master secret.
 */
export const PASSWORD_ACCOUNT_ENCRYPTION_MODE = "plain" as const;

export type PasswordAuthFailure = Readonly<{ ok: false; statusCode: number; error: PasswordAuthErrorCode }>;
export type PasswordAuthSuccess = Readonly<{ ok: true; token: string; account: AuthAccount; authSessionId?: string }>;
export type PasswordAuthResult = PasswordAuthSuccess | PasswordAuthFailure;

const accountSelect = { id: true, username: true, displayName: true, email: true, isAdmin: true } as const;

export function toAuthAccount(row: { id: string; username: string | null; displayName: string | null; email?: string | null; isAdmin: boolean }): AuthAccount {
    return { id: row.id, username: row.username ?? "", displayName: row.displayName ?? null, email: row.email ?? null, isAdmin: row.isAdmin };
}

function fail(statusCode: number, error: PasswordAuthErrorCode): PasswordAuthFailure {
    return { ok: false, statusCode, error };
}

export async function isSetupComplete(): Promise<boolean> {
    const row = await db.serverSetting.findUnique({ where: { key: SERVER_SETTING_SETUP }, select: { key: true } });
    return row !== null;
}

export async function getRegistrationMode(): Promise<RegistrationMode> {
    const row = await db.serverSetting.findUnique({ where: { key: SERVER_SETTING_REGISTRATION }, select: { value: true } });
    return row?.value === "open" ? "open" : "closed";
}

export async function setRegistrationMode(mode: RegistrationMode): Promise<void> {
    await db.serverSetting.upsert({
        where: { key: SERVER_SETTING_REGISTRATION },
        create: { key: SERVER_SETTING_REGISTRATION, value: mode },
        update: { value: mode },
    });
}

export async function getSetupStatus(): Promise<{ needsSetup: boolean; registration: RegistrationMode }> {
    const [setupComplete, registration] = await Promise.all([isSetupComplete(), getRegistrationMode()]);
    return { needsSetup: !setupComplete, registration };
}

export type SessionClient = AuthSessionMetadataInput;

function resolveSessionMetadata(client: SessionClient): AuthSessionMetadataInput {
    const label = client.label?.trim() || (client.kind === "cli" ? null : describeUserAgent(client.userAgent));
    return { ...client, label };
}

function validateCredentials(input: { username: unknown; password: unknown }):
    | { ok: true; username: string; password: string }
    | PasswordAuthFailure {
    const username = normalizeUsername(input.username);
    if (!username) return fail(400, "invalid-username");
    if (!isAcceptablePassword(input.password)) return fail(400, "weak-password");
    return { ok: true, username, password: input.password };
}

/** First-run setup: creates the admin account exactly once (race-safe through the unique "setup" key). */
export async function setupAdminAccount(params: {
    username: unknown;
    password: unknown;
    client: SessionClient;
}): Promise<PasswordAuthResult> {
    if (await isSetupComplete()) return fail(409, "setup-complete");
    const creds = validateCredentials(params);
    if (!creds.ok) return creds;
    const passwordHash = await hashPassword(creds.password);
    let created: { id: string; username: string | null; displayName: string | null; isAdmin: boolean };
    try {
        created = await inTx(async (tx) => {
            await tx.serverSetting.create({
                data: { key: SERVER_SETTING_SETUP, value: { completedAt: new Date().toISOString() } },
            });
            await tx.serverSetting.upsert({
                where: { key: SERVER_SETTING_REGISTRATION },
                create: { key: SERVER_SETTING_REGISTRATION, value: "closed" },
                update: {},
            });
            return await tx.account.create({
                data: { username: creds.username, passwordHash, passwordChangedAt: new Date(), isAdmin: true, encryptionMode: PASSWORD_ACCOUNT_ENCRYPTION_MODE },
                select: accountSelect,
            });
        });
    } catch (error) {
        if (isPrismaErrorCode(error, "P2002")) {
            // Lost the race (setup key) or the username already exists from a legacy account.
            if (await isSetupComplete()) return fail(409, "setup-complete");
            return fail(409, "username-taken");
        }
        throw error;
    }
    const token = await auth.createToken(created.id, resolveSessionMetadata(params.client));
    return { ok: true, token, account: toAuthAccount(created) };
}

/** Creates a regular (or admin) account. Used by self sign-up and by admins. Does not sign in. */
export async function createPasswordAccount(params: {
    username: unknown;
    password: unknown;
    isAdmin?: boolean;
}): Promise<{ ok: true; account: AuthAccount } | PasswordAuthFailure> {
    const creds = validateCredentials(params);
    if (!creds.ok) return creds;
    const passwordHash = await hashPassword(creds.password);
    try {
        const row = await db.account.create({
            data: {
                username: creds.username,
                passwordHash,
                passwordChangedAt: new Date(),
                isAdmin: params.isAdmin === true,
                encryptionMode: PASSWORD_ACCOUNT_ENCRYPTION_MODE,
            },
            select: accountSelect,
        });
        return { ok: true, account: toAuthAccount(row) };
    } catch (error) {
        if (isPrismaErrorCode(error, "P2002")) return fail(409, "username-taken");
        throw error;
    }
}

export async function registerPasswordAccount(params: {
    username: unknown;
    password: unknown;
    client: SessionClient;
}): Promise<PasswordAuthResult> {
    if (!(await isSetupComplete())) return fail(409, "setup-required");
    if ((await getRegistrationMode()) !== "open") return fail(403, "registration-closed");
    const created = await createPasswordAccount({ username: params.username, password: params.password });
    if (!created.ok) return created;
    const token = await auth.createToken(created.account.id, resolveSessionMetadata(params.client));
    return { ok: true, token, account: created.account };
}

/** Same error (`invalid-credentials`) and comparable timing for unknown user vs wrong password. */
export async function loginWithPassword(params: {
    username: unknown;
    password: unknown;
    client: SessionClient;
}): Promise<PasswordAuthResult> {
    const password = typeof params.password === "string" ? params.password : "";
    const username = normalizeUsername(params.username);
    const row = username
        ? await db.account.findUnique({
              where: { username },
              select: { ...accountSelect, passwordHash: true, disabledAt: true },
          })
        : null;
    if (!row || !row.passwordHash) {
        await verifyAgainstDummyHash(password);
        // Before first setup there are no accounts; say so (setup-status is public anyway) so the CLI
        // can tell the user to create the admin account instead of "wrong password".
        if (!(await isSetupComplete())) return fail(409, "setup-required");
        return fail(401, "invalid-credentials");
    }
    if (!(await verifyPassword(password, row.passwordHash))) {
        return fail(401, "invalid-credentials");
    }
    if (row.disabledAt) return fail(403, "account-disabled");
    if (needsRehash(row.passwordHash)) {
        const rehashed = await hashPassword(password);
        await db.account.update({ where: { id: row.id }, data: { passwordHash: rehashed } }).catch(() => {});
    }
    const token = await auth.createToken(row.id, resolveSessionMetadata(params.client));
    return { ok: true, token, account: toAuthAccount(row) };
}

export async function readAuthAccount(accountId: string): Promise<AuthAccount | null> {
    const row = await db.account.findUnique({ where: { id: accountId }, select: accountSelect });
    return row ? toAuthAccount(row) : null;
}
