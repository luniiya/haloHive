import { randomBytes, timingSafeEqual } from "node:crypto";
import * as nodeCrypto from "node:crypto";

/**
 * argon2id password hashing (OWASP baseline: m=19456 KiB, t=2, p=1) stored as a PHC string:
 * `$argon2id$v=19$m=19456,t=2,p=1$<salt b64>$<hash b64>` (unpadded standard base64).
 *
 * Runtime: Bun-compiled release binaries use `Bun.password`; Node (>= 24.7) uses `crypto.argon2`.
 * Both read and write the same PHC format, so hashes move freely between runtimes.
 */

export type Argon2Params = Readonly<{ memoryKiB: number; passes: number; parallelism: number }>;

export const PASSWORD_HASH_PARAMS: Argon2Params = Object.freeze({ memoryKiB: 19_456, passes: 2, parallelism: 1 });

const SALT_BYTES = 16;
const TAG_BYTES = 32;
const ARGON2_VERSION = 19;

type ParsedPhc = Readonly<{
    params: Argon2Params;
    salt: Buffer;
    hash: Buffer;
}>;

type Argon2Runtime = Readonly<{
    hash(password: string, params: Argon2Params): Promise<string>;
    verify(password: string, phc: string): Promise<boolean>;
}>;

type BunPasswordLike = {
    hash(password: string, options: { algorithm: "argon2id"; memoryCost: number; timeCost: number }): Promise<string>;
    verify(password: string, hash: string): Promise<boolean>;
};

type NodeArgon2Fn = (
    algorithm: "argon2id",
    parameters: {
        message: string | Buffer;
        nonce: Buffer;
        parallelism: number;
        tagLength: number;
        memory: number;
        passes: number;
    },
    callback: (error: Error | null, derivedKey: Buffer) => void,
) => void;

function encodeB64(buf: Buffer): string {
    return buf.toString("base64").replace(/=+$/, "");
}

function decodeB64(value: string): Buffer | null {
    if (!/^[A-Za-z0-9+/]+$/.test(value)) return null;
    return Buffer.from(value, "base64");
}

export function parsePhc(phc: string): ParsedPhc | null {
    const parts = phc.split("$");
    // ["", "argon2id", "v=19", "m=..,t=..,p=..", salt, hash]
    if (parts.length !== 6 || parts[0] !== "" || parts[1] !== "argon2id") return null;
    if (parts[2] !== `v=${ARGON2_VERSION}`) return null;
    const paramMap = new Map<string, number>();
    for (const kv of parts[3].split(",")) {
        const [k, v] = kv.split("=");
        const n = Number(v);
        if (!k || !Number.isSafeInteger(n) || n <= 0) return null;
        paramMap.set(k, n);
    }
    const memoryKiB = paramMap.get("m");
    const passes = paramMap.get("t");
    const parallelism = paramMap.get("p");
    if (!memoryKiB || !passes || !parallelism) return null;
    const salt = decodeB64(parts[4]);
    const hash = decodeB64(parts[5]);
    if (!salt || !hash || salt.length < 8 || hash.length < 16) return null;
    return { params: { memoryKiB, passes, parallelism }, salt, hash };
}

function formatPhc(params: Argon2Params, salt: Buffer, hash: Buffer): string {
    return `$argon2id$v=${ARGON2_VERSION}$m=${params.memoryKiB},t=${params.passes},p=${params.parallelism}$${encodeB64(salt)}$${encodeB64(hash)}`;
}

function nodeArgon2Fn(): NodeArgon2Fn | null {
    const fn = (nodeCrypto as unknown as { argon2?: NodeArgon2Fn }).argon2;
    return typeof fn === "function" ? fn : null;
}

function nodeDerive(fn: NodeArgon2Fn, password: string, salt: Buffer, params: Argon2Params, tagLength: number): Promise<Buffer> {
    return new Promise((resolve, reject) => {
        fn(
            "argon2id",
            {
                message: Buffer.from(password, "utf8"),
                nonce: salt,
                parallelism: params.parallelism,
                tagLength,
                memory: params.memoryKiB,
                passes: params.passes,
            },
            (error, derivedKey) => (error ? reject(error) : resolve(derivedKey)),
        );
    });
}

export function createNodeArgon2Runtime(fn: NodeArgon2Fn): Argon2Runtime {
    return {
        async hash(password, params) {
            const salt = randomBytes(SALT_BYTES);
            const hash = await nodeDerive(fn, password, salt, params, TAG_BYTES);
            return formatPhc(params, salt, hash);
        },
        async verify(password, phc) {
            const parsed = parsePhc(phc);
            if (!parsed) return false;
            const candidate = await nodeDerive(fn, password, parsed.salt, parsed.params, parsed.hash.length);
            return candidate.length === parsed.hash.length && timingSafeEqual(candidate, parsed.hash);
        },
    };
}

export function createBunArgon2Runtime(bunPassword: BunPasswordLike): Argon2Runtime {
    return {
        async hash(password, params) {
            if (params.parallelism !== 1) {
                throw new Error("Bun.password only supports argon2 parallelism=1");
            }
            return await bunPassword.hash(password, {
                algorithm: "argon2id",
                memoryCost: params.memoryKiB,
                timeCost: params.passes,
            });
        },
        async verify(password, phc) {
            if (!parsePhc(phc)) return false;
            try {
                return await bunPassword.verify(password, phc);
            } catch {
                return false;
            }
        },
    };
}

let cachedRuntime: Argon2Runtime | null = null;

function resolveRuntime(): Argon2Runtime {
    if (cachedRuntime) return cachedRuntime;
    const bun = (globalThis as { Bun?: { password?: BunPasswordLike } }).Bun;
    if (bun?.password) {
        cachedRuntime = createBunArgon2Runtime(bun.password);
        return cachedRuntime;
    }
    const fn = nodeArgon2Fn();
    if (!fn) {
        throw new Error("argon2 is unavailable: run the server on Node >= 24.7 or Bun");
    }
    cachedRuntime = createNodeArgon2Runtime(fn);
    return cachedRuntime;
}

export async function hashPassword(password: string, params: Argon2Params = PASSWORD_HASH_PARAMS): Promise<string> {
    return await resolveRuntime().hash(password, params);
}

export async function verifyPassword(password: string, phc: string | null | undefined): Promise<boolean> {
    if (typeof phc !== "string" || !phc) return false;
    return await resolveRuntime().verify(password, phc);
}

/** True when the stored hash is unreadable or uses weaker/different parameters than the current baseline. */
export function needsRehash(phc: string, params: Argon2Params = PASSWORD_HASH_PARAMS): boolean {
    const parsed = parsePhc(phc);
    if (!parsed) return true;
    return (
        parsed.params.memoryKiB !== params.memoryKiB ||
        parsed.params.passes !== params.passes ||
        parsed.params.parallelism !== params.parallelism
    );
}

let dummyHashPromise: Promise<string> | null = null;

/**
 * Runs a full verification against a fixed dummy hash so that "unknown user" takes the same time as
 * "wrong password". Always resolves to false.
 */
export async function verifyAgainstDummyHash(password: string): Promise<false> {
    dummyHashPromise ??= hashPassword("halohive-dummy-password-for-timing");
    await verifyPassword(password, await dummyHashPromise);
    return false;
}

export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 1024;

export function isAcceptablePassword(password: unknown): password is string {
    return typeof password === "string" && password.length >= PASSWORD_MIN_LENGTH && password.length <= PASSWORD_MAX_LENGTH;
}
