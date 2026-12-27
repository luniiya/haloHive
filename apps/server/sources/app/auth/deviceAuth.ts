import { createHash, randomBytes, randomInt } from "node:crypto";
import {
    DEVICE_USER_CODE_ALPHABET,
    DEVICE_USER_CODE_LENGTH,
    formatDeviceUserCode,
    normalizeDeviceUserCode,
    type AuthAccount,
    type DeviceAuthErrorCode,
    type DeviceAuthRequestInfo,
    type DeviceAuthState,
} from "@halohive/protocol";

import { db } from "@/storage/db";
import { isPrismaErrorCode } from "@/storage/prisma";
import { auth } from "./auth";
import { normalizeAuthSessionMetadata } from "./authSessionMetadata";
import { readAuthAccount } from "./passwordAccounts";

export const DEVICE_AUTH_TTL_MS = 10 * 60 * 1000;
export const DEVICE_AUTH_POLL_INTERVAL_SECONDS = 2;
/** Polls closer together than this are answered with `slow_down`. */
const DEVICE_AUTH_MIN_POLL_GAP_MS = DEVICE_AUTH_POLL_INTERVAL_SECONDS * 1000 - 500;

export function hashDeviceCode(deviceCode: string): string {
    return createHash("sha256").update(deviceCode, "utf8").digest("hex");
}

export function generateDeviceUserCode(): string {
    let out = "";
    for (let i = 0; i < DEVICE_USER_CODE_LENGTH; i++) {
        out += DEVICE_USER_CODE_ALPHABET[randomInt(DEVICE_USER_CODE_ALPHABET.length)];
    }
    return out;
}

type DeviceRow = {
    userCode: string;
    kind: string;
    label: string | null;
    requestIp: string | null;
    createdAt: Date;
    expiresAt: Date;
    approvedAt: Date | null;
    deniedAt: Date | null;
    consumedAt: Date | null;
};

export function resolveDeviceAuthState(row: DeviceRow, now = Date.now()): DeviceAuthState {
    if (row.consumedAt) return "consumed";
    if (row.deniedAt) return "denied";
    if (row.approvedAt) return "approved";
    if (row.expiresAt.getTime() <= now) return "expired";
    return "pending";
}

export async function startDeviceAuth(params: {
    label?: string | null;
    requestIp?: string | null;
    webappUrl: string;
}): Promise<{
    deviceCode: string;
    userCode: string;
    verificationUrl: string;
    verificationUrlComplete: string;
    expiresAt: number;
    interval: number;
}> {
    const meta = normalizeAuthSessionMetadata({ kind: "cli", label: params.label, ip: params.requestIp });
    const deviceCode = randomBytes(32).toString("base64url");
    const expiresAt = new Date(Date.now() + DEVICE_AUTH_TTL_MS);
    for (let attempt = 0; ; attempt++) {
        const userCode = generateDeviceUserCode();
        try {
            await db.deviceAuthRequest.create({
                data: {
                    deviceCodeHash: hashDeviceCode(deviceCode),
                    userCode,
                    kind: "cli",
                    label: meta.label,
                    requestIp: meta.ip,
                    expiresAt,
                },
            });
            const base = params.webappUrl.replace(/\/+$/, "");
            const display = formatDeviceUserCode(userCode);
            return {
                deviceCode,
                userCode: display,
                verificationUrl: `${base}/device`,
                verificationUrlComplete: `${base}/device?code=${display}`,
                expiresAt: expiresAt.getTime(),
                interval: DEVICE_AUTH_POLL_INTERVAL_SECONDS,
            };
        } catch (error) {
            // userCode collision: retry with a new code (20^8 space, practically never).
            if (attempt < 5 && isPrismaErrorCode(error, "P2002")) continue;
            throw error;
        }
    }
}

export type DeviceTokenResult =
    | { ok: true; token: string; account: AuthAccount }
    | { ok: false; statusCode: number; error: DeviceAuthErrorCode };

export async function pollDeviceAuthToken(params: { deviceCode: string }): Promise<DeviceTokenResult> {
    const row = await db.deviceAuthRequest.findUnique({ where: { deviceCodeHash: hashDeviceCode(params.deviceCode) } });
    if (!row) return { ok: false, statusCode: 400, error: "invalid_grant" };
    const now = Date.now();
    const state = resolveDeviceAuthState(row, now);
    if (state === "consumed") return { ok: false, statusCode: 410, error: "expired_token" };
    if (state === "denied") return { ok: false, statusCode: 403, error: "access_denied" };
    if (state === "expired") return { ok: false, statusCode: 410, error: "expired_token" };

    if (state === "pending") {
        const tooFast = row.lastPolledAt !== null && now - row.lastPolledAt.getTime() < DEVICE_AUTH_MIN_POLL_GAP_MS;
        await db.deviceAuthRequest.update({ where: { id: row.id }, data: { lastPolledAt: new Date(now) } });
        return { ok: false, statusCode: 400, error: tooFast ? "slow_down" : "authorization_pending" };
    }

    // approved: hand the token out exactly once.
    const claimed = await db.deviceAuthRequest.updateMany({
        where: { id: row.id, consumedAt: null },
        data: { consumedAt: new Date(now), lastPolledAt: new Date(now) },
    });
    if (claimed.count !== 1 || !row.authSessionId || !row.approvedByAccountId) {
        return { ok: false, statusCode: 410, error: "expired_token" };
    }
    const account = await readAuthAccount(row.approvedByAccountId);
    if (!account) return { ok: false, statusCode: 403, error: "access_denied" };
    const token = auth.signTokenForAuthSession({ accountId: row.approvedByAccountId, authSessionId: row.authSessionId });
    return { ok: true, token, account };
}

function toInfo(row: DeviceRow): DeviceAuthRequestInfo {
    return {
        userCode: formatDeviceUserCode(row.userCode),
        kind: row.kind,
        label: row.label,
        requestIp: row.requestIp,
        createdAt: row.createdAt.getTime(),
        expiresAt: row.expiresAt.getTime(),
        state: resolveDeviceAuthState(row),
    };
}

export async function readDeviceAuthRequest(rawUserCode: unknown): Promise<DeviceAuthRequestInfo | null> {
    const userCode = normalizeDeviceUserCode(rawUserCode);
    if (!userCode) return null;
    const row = await db.deviceAuthRequest.findUnique({ where: { userCode } });
    return row ? toInfo(row) : null;
}

export type DeviceDecisionResult =
    | { ok: true; info: DeviceAuthRequestInfo }
    | { ok: false; statusCode: number; error: "not-found" | "expired" | "already-decided" };

async function decide(params: {
    userCode: unknown;
    accountId: string;
    approve: boolean;
}): Promise<DeviceDecisionResult> {
    const userCode = normalizeDeviceUserCode(params.userCode);
    if (!userCode) return { ok: false, statusCode: 404, error: "not-found" };
    const row = await db.deviceAuthRequest.findUnique({ where: { userCode } });
    if (!row) return { ok: false, statusCode: 404, error: "not-found" };
    const state = resolveDeviceAuthState(row);
    if (state === "expired") return { ok: false, statusCode: 410, error: "expired" };
    if (state !== "pending") return { ok: false, statusCode: 409, error: "already-decided" };

    const now = new Date();
    if (!params.approve) {
        const res = await db.deviceAuthRequest.updateMany({
            where: { id: row.id, approvedAt: null, deniedAt: null },
            data: { deniedAt: now },
        });
        if (res.count !== 1) return { ok: false, statusCode: 409, error: "already-decided" };
        return { ok: true, info: toInfo({ ...row, deniedAt: now }) };
    }

    const session = await db.authSession.create({
        data: { accountId: params.accountId, kind: "cli", label: row.label, ip: row.requestIp },
        select: { id: true },
    });
    const res = await db.deviceAuthRequest.updateMany({
        where: { id: row.id, approvedAt: null, deniedAt: null },
        data: { approvedAt: now, approvedByAccountId: params.accountId, authSessionId: session.id },
    });
    if (res.count !== 1) {
        await db.authSession.delete({ where: { id: session.id } }).catch(() => {});
        return { ok: false, statusCode: 409, error: "already-decided" };
    }
    return { ok: true, info: toInfo({ ...row, approvedAt: now }) };
}

export function approveDeviceAuth(params: { userCode: unknown; accountId: string }): Promise<DeviceDecisionResult> {
    return decide({ ...params, approve: true });
}

export function denyDeviceAuth(params: { userCode: unknown; accountId: string }): Promise<DeviceDecisionResult> {
    return decide({ ...params, approve: false });
}

/** Housekeeping: drop requests that expired more than a day ago. */
export async function pruneExpiredDeviceAuthRequests(now = Date.now()): Promise<number> {
    const res = await db.deviceAuthRequest.deleteMany({ where: { expiresAt: { lt: new Date(now - 24 * 60 * 60 * 1000) } } });
    return res.count;
}
