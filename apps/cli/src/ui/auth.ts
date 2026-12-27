import { selectMachineIdentityInSettings } from '@/auth/machineIdentitySettings';
import { configuration } from "@/configuration";
import { readCredentials, readSettings, updateSettings, Credentials } from "@/persistence";
import { sanitizeServerIdForFilesystem } from "@/server/serverId";
import { randomUUID } from 'node:crypto';
import { logger } from './logger';
import { ensureDaemonRunningForSessionCommand, shouldAutoStartDaemonAfterAuth } from '@/daemon/ensureDaemon';
import { decodeJwtPayload } from '@/cloud/decodeJwtPayload';
import { runDeviceLogin, runPasswordLogin } from '@/auth/cliLogin';
import { CliAuthApiError } from '@/auth/passwordAuthApi';

/**
 * How long this terminal will wait for the sign-in to be approved.
 *
 * Unbounded by default (until the code expires on the relay). Callers that hand this flow a
 * terminal they have to give back - `hh setup`, which runs `auth login` with inherited
 * stdio - ask for a bound with `hh auth login --wait-timeout <seconds>`, which arrives here
 * as `HALOHIVE_AUTH_WAIT_TIMEOUT_MS`.
 */
function resolveTerminalAuthWaitTimeoutMs(): number | null {
    const raw = Number.parseInt(String(process.env.HALOHIVE_AUTH_WAIT_TIMEOUT_MS ?? ''), 10);
    return Number.isFinite(raw) && raw > 0 ? raw : null;
}

/**
 * `HALOHIVE_AUTH_METHOD`: `password` signs in with username/password; anything else (`device`,
 * the legacy `web`/`mobile`/`browser` values, unset) uses device approval in the web UI.
 */
export function resolveCliLoginMethod(raw: string | undefined): 'device' | 'password' {
    return String(raw ?? '').trim().toLowerCase() === 'password' ? 'password' : 'device';
}

function rehydrateRelayScopeEnvFromConfiguration(): void {
    const activeServerId = sanitizeServerIdForFilesystem(configuration.activeServerId ?? '', '');
    if (activeServerId) {
        process.env.HALOHIVE_ACTIVE_SERVER_ID = activeServerId;
    }

    const serverUrl = String(configuration.serverUrl ?? '').trim();
    if (serverUrl) {
        process.env.HALOHIVE_SERVER_URL = serverUrl;
    }

    const publicServerUrl = String(configuration.publicServerUrl ?? '').trim();
    if (publicServerUrl) {
        process.env.HALOHIVE_PUBLIC_SERVER_URL = publicServerUrl;
    }

    const webappUrl = String(configuration.webappUrl ?? '').trim();
    if (webappUrl) {
        process.env.HALOHIVE_WEBAPP_URL = webappUrl;
    }
}

export async function doAuth(): Promise<Credentials | null> {
    const serverUrl = configuration.apiServerUrl;
    try {
        if (resolveCliLoginMethod(process.env.HALOHIVE_AUTH_METHOD) === 'password') {
            return await runPasswordLogin({
                serverUrl,
                username: process.env.HALOHIVE_AUTH_USERNAME ?? null,
                passwordFromStdin: String(process.env.HALOHIVE_AUTH_PASSWORD_STDIN ?? '') === '1',
            });
        }
        const noOpenRaw = String(process.env.HALOHIVE_NO_BROWSER_OPEN ?? '').trim().toLowerCase();
        return await runDeviceLogin({
            serverUrl,
            noOpen: Boolean(noOpenRaw) && noOpenRaw !== '0' && noOpenRaw !== 'false',
            waitTimeoutMs: resolveTerminalAuthWaitTimeoutMs(),
        });
    } catch (error) {
        if (error instanceof CliAuthApiError && error.code === 'network') {
            throw new Error(`Couldn't reach the relay at ${serverUrl} to sign in (${error.message}). Check it is running and reachable, then try again.`);
        }
        throw error;
    }
}

export async function ensureMachineIdInSettings(opts?: {
    forceNew?: boolean;
    accountId?: string | null;
}): Promise<{ machineId: string }> {
    const forceNew = opts?.forceNew ?? false;
    const accountId = typeof opts?.accountId === 'string' ? opts.accountId.trim() : '';

    const settings = await updateSettings(async s => {
        const activeServerId = sanitizeServerIdForFilesystem(
            configuration.activeServerId ?? s.activeServerId ?? 'cloud',
            'cloud',
        );

        return selectMachineIdentityInSettings(s, {
            serverId: activeServerId,
            accountId,
            forceNew,
            createMachineId: randomUUID,
        });
    });

    if (!settings.machineId) throw new Error('Failed to ensure machine id in settings');
    return { machineId: settings.machineId };
}

export async function ensureMachineIdForCredentials(
    credentials: Credentials,
    opts?: { forceNew?: boolean },
): Promise<{ machineId: string }> {
    let tokenPayload: Record<string, unknown> | null = null;
    try {
        tokenPayload = decodeJwtPayload(credentials.token);
    } catch {
        tokenPayload = null;
    }
    const accountId = credentials.account?.id
        ?? (typeof tokenPayload?.sub === 'string' ? tokenPayload.sub.trim() : null);

    let previousAccountId: string | null = null;
    let activeServerIdForLog: string | null = null;
    if (accountId) {
        try {
            const settings = await readSettings();
            const activeServerId = sanitizeServerIdForFilesystem(
                configuration.activeServerId ?? settings.activeServerId ?? 'cloud',
                'cloud',
            );
            activeServerIdForLog = activeServerId;
            const prev = settings.lastTokenSubByServerId?.[activeServerId];
            previousAccountId = typeof prev === 'string' ? prev.trim() : null;
        } catch {
            // best-effort only
        }
    }

    const ensured = await ensureMachineIdInSettings({
        accountId,
        forceNew: Boolean(opts?.forceNew) && !accountId,
    });
    if (accountId && previousAccountId && previousAccountId !== accountId) {
        logger.info(
            `[AUTH] tokenSub changed for server=${activeServerIdForLog ?? 'unknown'} machineId=${ensured.machineId} (account ids redacted)`,
        );
    }

    return ensured;
}


/**
 * Ensure authentication and machine setup
 * This replaces the onboarding flow and ensures everything is ready
 */
export async function authAndSetupMachineIfNeeded(opts: Readonly<{
    callerIntent?: 'standalone' | 'setup-managed';
    /** Dispatch applies the selected backend's daemon policy after authentication. */
    deferDaemonAutostart?: boolean;
}> = {}): Promise<{
    credentials: Credentials;
    machineId: string;
}> {
    logger.debug('[AUTH] Starting auth and machine setup...');

    // Step 1: Handle authentication
    let credentials = await readCredentials();
    let newAuth = false;

    if (!credentials) {
        logger.debug('[AUTH] No credentials found, starting authentication flow...');
        const authResult = await doAuth();
        if (!authResult) {
            throw new Error('Authentication failed or was cancelled');
        }
        credentials = authResult;
        newAuth = true;
    } else {
        logger.debug('[AUTH] Using existing credentials');
    }

    // Make sure we have a machine ID.
    // Server machine entity will be created either by the daemon or by the CLI.
    const { machineId } = await ensureMachineIdForCredentials(credentials, { forceNew: newAuth });

    logger.debug(`[AUTH] Machine ID: ${machineId}`);
    rehydrateRelayScopeEnvFromConfiguration();

    if (
      !opts.deferDaemonAutostart && shouldAutoStartDaemonAfterAuth({
        env: process.env,
        isDaemonProcess: configuration.isDaemonProcess,
        startedBy: 'terminal',
        callerIntent: opts.callerIntent,
      })
    ) {
      try {
        await ensureDaemonRunningForSessionCommand();
      } catch (e) {
        // Non-fatal: the session can still run without daemon, but remote spawn/control will be degraded.
        logger.debug('[AUTH] Failed to auto-start daemon (non-fatal)', e);
      }
    }

    return { credentials, machineId };
}
