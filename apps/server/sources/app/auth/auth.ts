import * as privacyKit from "privacy-kit";
import { log } from "@/utils/logging/log";
import { LRUTtlMap } from "@/utils/collections/lru";
import { db } from "@/storage/db";
import { deriveSessionTokenKey, signSessionToken, verifySessionTokenSignature } from "./sessionTokens";
import { type AuthSessionMetadataInput, normalizeAuthSessionMetadata } from "./authSessionMetadata";
import {
    isOAuthStateUnavailableError,
    OAuthStateUnavailableError,
} from "./oauthStateErrors";

interface TokenGeneratorLike {
    new: (payload: any) => Promise<string>;
    publicKey: Uint8Array | number[];
}

interface TokenVerifierLike {
    verify: (token: string) => Promise<any>;
}

export type VerifiedToken = Readonly<{ userId: string; authSessionId: string }>;

export type CreateTokenOptions = AuthSessionMetadataInput;

const AUTH_SESSION_LAST_SEEN_THROTTLE_MS = 5 * 60 * 1000;

interface OAuthStateTokens {
    oauthStateVerifier: TokenVerifierLike;
    oauthStateGenerator: TokenGeneratorLike;
}

type OAuthStatePayload = Readonly<{
    flow: "connect" | "auth";
    provider: string;
    sid?: string | null;
    userId?: string | null;
    publicKey?: string | null;
    proofHash?: string | null;
}>;

class AuthModule {
    private tokenCache: LRUTtlMap<string, VerifiedToken> | null = null;
    private sessionTokenKey: Buffer | null = null;
    private oauthStateTokens: OAuthStateTokens | null = null;
    private oauthStateTokensInitPromise: Promise<OAuthStateTokens> | null = null;

    private resolveAuthTokenCacheTtlMsFromEnv(env: NodeJS.ProcessEnv): number {
        const raw = (env.AUTH_TOKEN_CACHE_TTL_SECONDS ?? "").toString().trim();
        const parsed = raw ? Number.parseInt(raw, 10) : Number.NaN;
        const seconds = Number.isFinite(parsed) && parsed > 0 ? parsed : 60;
        const clampedSeconds = Math.max(1, Math.min(3_600, seconds));
        return clampedSeconds * 1000;
    }

    private resolveAuthTokenCacheMaxEntriesFromEnv(env: NodeJS.ProcessEnv): number {
        const raw = (env.AUTH_TOKEN_CACHE_MAX_ENTRIES ?? "").toString().trim();
        const parsed = raw ? Number.parseInt(raw, 10) : Number.NaN;
        const maxEntries = Number.isFinite(parsed) && parsed >= 0 ? parsed : 4096;
        return Math.max(0, Math.min(200_000, maxEntries));
    }
    
    private resolveOauthStateTtlMsFromEnv(env: NodeJS.ProcessEnv): number {
        const raw = (env.OAUTH_STATE_TTL_SECONDS ?? "").toString().trim();
        const parsed = raw ? Number.parseInt(raw, 10) : Number.NaN;
        const seconds = Number.isFinite(parsed) && parsed > 0 ? parsed : 600;
        const clampedSeconds = Math.max(60, Math.min(3600, seconds));
        return clampedSeconds * 1000;
    }

    private requireMasterSecret(env: NodeJS.ProcessEnv): string {
        const masterSecret = (env.HANDY_MASTER_SECRET ?? "").toString().trim();
        if (!masterSecret) {
            throw new Error("HANDY_MASTER_SECRET is required");
        }
        return masterSecret;
    }

    private async getOauthStateTokens(): Promise<OAuthStateTokens> {
        if (this.oauthStateTokens) {
            return this.oauthStateTokens;
        }
        if (this.oauthStateTokensInitPromise) {
            return await this.oauthStateTokensInitPromise;
        }
        const masterSecret = this.requireMasterSecret(process.env);
        const oauthStateTtlMs = this.resolveOauthStateTtlMsFromEnv(process.env);
        this.oauthStateTokensInitPromise = (async () => {
            try {
                const oauthStateGenerator = await privacyKit.createEphemeralTokenGenerator({
                    service: "halohive-oauth-state",
                    seed: masterSecret,
                    ttl: oauthStateTtlMs,
                });
                const oauthStateVerifier = await privacyKit.createEphemeralTokenVerifier({
                    service: "halohive-oauth-state",
                    publicKey: Uint8Array.from(oauthStateGenerator.publicKey),
                });
                return { oauthStateGenerator, oauthStateVerifier };
            } catch (error) {
                const errorName =
                    error && typeof error === "object" && "name" in error
                        ? String(error.name)
                        : "unknown";
                log(
                    { module: "auth", level: "warn" },
                    `OAuth state backend unavailable (ephemeral token init failed; error=${errorName})`
                );
                throw new OAuthStateUnavailableError();
            }
        })();

        try {
            this.oauthStateTokens = await this.oauthStateTokensInitPromise;
            return this.oauthStateTokens;
        } finally {
            this.oauthStateTokensInitPromise = null;
        }
    }

    async init(): Promise<void> {
        if (this.sessionTokenKey) {
            return; // Already initialized
        }

        log({ module: 'auth' }, 'Initializing auth module...');

        this.sessionTokenKey = deriveSessionTokenKey(this.requireMasterSecret(process.env));

        const tokenCacheMaxEntries = this.resolveAuthTokenCacheMaxEntriesFromEnv(process.env);
        if (tokenCacheMaxEntries > 0) {
            const tokenCacheTtlMs = this.resolveAuthTokenCacheTtlMsFromEnv(process.env);
            this.tokenCache = new LRUTtlMap({
                maxSize: tokenCacheMaxEntries,
                ttlMs: tokenCacheTtlMs,
            });
        } else {
            this.tokenCache = null;
        }

        log({ module: 'auth' }, 'Auth module initialized');
    }

    private requireKey(): Buffer {
        if (!this.sessionTokenKey) {
            throw new Error('Auth module not initialized');
        }
        return this.sessionTokenKey;
    }

    /** Signs a token for an existing AuthSession row. */
    signTokenForAuthSession(params: { accountId: string; authSessionId: string }): string {
        return signSessionToken(
            { sub: params.accountId, sid: params.authSessionId, iat: Math.floor(Date.now() / 1000) },
            this.requireKey(),
        );
    }

    /** Creates a new AuthSession (signed-in device) for the account and returns its bearer token. */
    async createToken(userId: string, options: CreateTokenOptions = {}): Promise<string> {
        const key = this.requireKey();
        const metadata = normalizeAuthSessionMetadata(options);
        const session = await db.authSession.create({
            data: { accountId: userId, ...metadata },
            select: { id: true },
        });
        const token = signSessionToken({ sub: userId, sid: session.id, iat: Math.floor(Date.now() / 1000) }, key);
        this.tokenCache?.set(token, { userId, authSessionId: session.id });
        return token;
    }

    /**
     * Valid = server signature + AuthSession row exists for that account, is not revoked and not expired.
     * Account-level checks (disabled) live in enforceLoginEligibility.
     */
    async verifyToken(token: string): Promise<VerifiedToken | null> {
        const cached = this.tokenCache?.get(token);
        if (cached) {
            return cached;
        }

        const claims = verifySessionTokenSignature(token, this.requireKey());
        if (!claims) {
            return null;
        }

        try {
            const session = await db.authSession.findUnique({
                where: { id: claims.sid },
                select: { accountId: true, revokedAt: true, expiresAt: true, lastSeenAt: true },
            });
            if (!session || session.accountId !== claims.sub || session.revokedAt) {
                return null;
            }
            const now = Date.now();
            if (session.expiresAt && session.expiresAt.getTime() <= now) {
                return null;
            }
            if (now - session.lastSeenAt.getTime() > AUTH_SESSION_LAST_SEEN_THROTTLE_MS) {
                await db.authSession
                    .update({ where: { id: claims.sid }, data: { lastSeenAt: new Date(now) } })
                    .catch(() => {});
            }
            const verified: VerifiedToken = { userId: claims.sub, authSessionId: claims.sid };
            this.tokenCache?.set(token, verified);
            return verified;
        } catch (error) {
            log({ module: 'auth', level: 'error' }, `Token verification failed: ${error}`);
            return null;
        }
    }

    /** Drops cached verifications for one auth session (call after revoking it). */
    invalidateAuthSession(authSessionId: string): void {
        this.invalidateCacheWhere((entry) => entry.authSessionId === authSessionId);
    }

    invalidateUserTokens(userId: string): void {
        this.invalidateCacheWhere((entry) => entry.userId === userId);
        log({ module: 'auth' }, `Invalidated tokens for user: ${userId}`);
    }

    private invalidateCacheWhere(predicate: (entry: VerifiedToken) => boolean): void {
        if (!this.tokenCache) {
            return;
        }
        const tokensToDelete: string[] = [];
        for (const [token, entry] of this.tokenCache.entries()) {
            if (predicate(entry)) {
                tokensToDelete.push(token);
            }
        }
        for (const token of tokensToDelete) {
            this.tokenCache.delete(token);
        }
    }

    invalidateToken(token: string): void {
        this.tokenCache?.delete(token);
    }

    getCacheStats(): { size: number; oldestEntry: number | null } {
        if (!this.tokenCache || this.tokenCache.size === 0) {
            return { size: 0, oldestEntry: null };
        }

        return {
            size: this.tokenCache.size,
            oldestEntry: this.tokenCache.peekOldestAccessedAt()
        };
    }
    
    async createOauthStateToken(payload: OAuthStatePayload): Promise<string> {
        if (!this.sessionTokenKey) {
            throw new Error("Auth module not initialized");
        }
        const oauthStateTokens = await this.getOauthStateTokens();

        const provider = payload.provider?.toString().trim().toLowerCase() ?? "";
        if (!provider) {
            throw new Error("Invalid OAuth provider");
        }

        const flow = payload.flow;
        if (flow !== "auth" && flow !== "connect") {
            throw new Error(`Invalid OAuth flow: ${String(flow)}`);
        }
        const sid = payload.sid?.toString().trim() || null;
        const userId = payload.userId?.toString().trim() || null;
        const publicKey = payload.publicKey?.toString().trim() || null;
        const proofHash = payload.proofHash?.toString().trim() || null;

        return await oauthStateTokens.oauthStateGenerator.new({
            user: "oauth-state",
            extras: {
                provider,
                flow,
                sid,
                userId,
                publicKey,
                proofHash,
            },
        });
    }

    async verifyOauthStateToken(token: string): Promise<{
        flow: "connect" | "auth";
        provider: string;
        sid: string | null;
        userId: string | null;
        publicKey: string | null;
        proofHash: string | null;
    } | null> {
        if (!this.sessionTokenKey) {
            throw new Error("Auth module not initialized");
        }

        try {
            const oauthStateTokens = await this.getOauthStateTokens();
            const verified: any = await oauthStateTokens.oauthStateVerifier.verify(token);
            if (!verified) {
                return null;
            }

            if (verified.user !== "oauth-state") return null;
            const extras = verified.extras ?? {};
            const provider = typeof extras.provider === "string" ? extras.provider.trim().toLowerCase() : "";
            const flow = extras.flow === "auth" ? "auth" : extras.flow === "connect" ? "connect" : null;
            if (!provider || !flow) return null;

            return {
                flow,
                provider,
                sid: typeof extras.sid === "string" && extras.sid.trim() ? extras.sid.trim() : null,
                userId: typeof extras.userId === "string" && extras.userId.trim() ? extras.userId.trim() : null,
                publicKey:
                    typeof extras.publicKey === "string" && extras.publicKey.trim()
                        ? extras.publicKey.trim()
                        : null,
                proofHash:
                    typeof extras.proofHash === "string" && extras.proofHash.trim()
                        ? extras.proofHash.trim()
                        : null,
            };
        } catch (error) {
            if (isOAuthStateUnavailableError(error)) {
                return null;
            }
            // Avoid logging the raw token or verifier error payloads (which can include sensitive details).
            log({ module: "auth", level: "error" }, "OAuth state token verification failed");
            return null;
        }
    }

    // Cleanup old entries (optional - can be called periodically)
    cleanup(): void {
        this.tokenCache?.pruneExpired();

        const stats = this.getCacheStats();
        log({ module: 'auth' }, `Token cache size: ${stats.size} entries`);
    }
}

// Global instance
export const auth = new AuthModule();
