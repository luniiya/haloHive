/**
 * The two ways this computer signs in (owner decision: approve in the web UI by default, or
 * username/password):
 *
 * - Device approval: POST /v1/auth/device, show the code + link (and a QR for a phone browser),
 *   poll /v1/auth/device/token until someone signed in to the web UI approves it.
 * - Password: POST /v1/auth/login with `client.kind = 'cli'`. The password comes from a hidden
 *   prompt or stdin, never from argv.
 *
 * Both return the stored v2 credentials; machine registration stays in `authAndSetupMachineIfNeeded`.
 */
import os from 'node:os';
import chalk from 'chalk';

import { formatDeviceUserCode, normalizeDeviceUserCode, type AuthTokenResponse } from '@halohive/protocol';
import { cmd, createStepPrinter, definitionList, info, ok, sectionTitle } from '@halohive/cli-common/output';

import { writeCredentialsAccount, type Credentials } from '@/persistence';
import { displayQRCode } from '@/ui/qrcode';
import { openBrowser as openBrowserDefault } from '@/ui/openBrowser';
import { isInteractiveTerminal, promptInput, promptSecretInput } from '@/terminal/prompts/promptInput';

import {
  CliAuthApiError,
  loginWithPasswordRequest,
  pollDeviceAuthToken,
  startDeviceAuthRequest,
  type PasswordAuthFetch,
} from './passwordAuthApi';

import { CLI_LOGIN_COMMAND } from './cliLoginCommand';

export { CLI_LOGIN_COMMAND };

export function readCliSessionLabel(): string {
  const host = os.hostname().trim();
  return (host || 'CLI').slice(0, 120);
}

export async function storeSignedInCredentials(response: AuthTokenResponse): Promise<Credentials> {
  return await writeCredentialsAccount({
    token: response.token,
    accountId: response.account.id,
    username: response.account.username,
  });
}

function readFlagEnabled(raw: string | undefined): boolean {
  const value = String(raw ?? '').trim().toLowerCase();
  return Boolean(value) && value !== '0' && value !== 'false';
}

function readPositiveIntEnv(raw: string | undefined): number | null {
  const parsed = Number.parseInt(String(raw ?? ''), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

// ---------------------------------------------------------------------------
// Device approval
// ---------------------------------------------------------------------------

export type DeviceLoginOutcome =
  | Readonly<{ status: 'approved'; response: AuthTokenResponse }>
  | Readonly<{ status: 'denied' | 'expired' | 'timeout' | 'cancelled' }>;

export type WaitForDeviceApprovalParams = Readonly<{
  serverUrl: string;
  deviceCode: string;
  /** Server-suggested poll interval in seconds. */
  intervalSeconds: number;
  /** Epoch ms when the request expires on the server. */
  expiresAtMs: number;
  /** Stop waiting after this long (null = until the request expires). */
  waitTimeoutMs?: number | null;
  /** Test override for the interval (also `HALOHIVE_AUTH_POLL_INTERVAL_MS`). */
  pollIntervalMs?: number | null;
  isCancelled?: () => boolean;
  fetchImpl?: PasswordAuthFetch;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
}>;

const SLOW_DOWN_STEP_MS = 5_000;

/**
 * Polls until approved/denied/expired. Network blips keep polling (the request stays valid on the
 * server); any other unexpected error is thrown.
 */
export async function waitForDeviceApproval(params: WaitForDeviceApprovalParams): Promise<DeviceLoginOutcome> {
  const now = params.now ?? Date.now;
  const sleep = params.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const overrideMs = params.pollIntervalMs ?? readPositiveIntEnv(process.env.HALOHIVE_AUTH_POLL_INTERVAL_MS);
  let intervalMs = overrideMs ?? Math.max(1, params.intervalSeconds) * 1000;
  const deadline = params.waitTimeoutMs ? now() + params.waitTimeoutMs : null;

  while (true) {
    if (params.isCancelled?.()) return { status: 'cancelled' };
    if (now() >= params.expiresAtMs) return { status: 'expired' };
    if (deadline !== null && now() >= deadline) return { status: 'timeout' };

    let result;
    try {
      result = await pollDeviceAuthToken({
        serverUrl: params.serverUrl,
        deviceCode: params.deviceCode,
        fetchImpl: params.fetchImpl,
      });
    } catch (error) {
      if (error instanceof CliAuthApiError && (error.code === 'network' || (error.status ?? 0) >= 500 || error.status === 429)) {
        await sleep(intervalMs);
        continue;
      }
      throw error;
    }

    switch (result.state) {
      case 'approved':
        return { status: 'approved', response: result.response };
      case 'denied':
        return { status: 'denied' };
      case 'expired':
      case 'invalid':
        return { status: 'expired' };
      case 'slow_down':
        // RFC 8628: back off by 5 s on slow_down (test overrides keep their own pace).
        if (overrideMs === null) intervalMs += SLOW_DOWN_STEP_MS;
        break;
      case 'pending':
        break;
    }
    await sleep(intervalMs);
  }
}

export type DeviceLoginParams = Readonly<{
  serverUrl: string;
  noOpen?: boolean;
  waitTimeoutMs?: number | null;
  openBrowser?: (url: string) => Promise<boolean>;
  fetchImpl?: PasswordAuthFetch;
}>;

/** Interactive/default sign-in: print the code + link, open the browser, wait for approval. */
export async function runDeviceLogin(params: DeviceLoginParams): Promise<Credentials | null> {
  const start = await startDeviceAuthRequest({
    serverUrl: params.serverUrl,
    label: readCliSessionLabel(),
    fetchImpl: params.fetchImpl,
  });
  const normalized = normalizeDeviceUserCode(start.userCode);
  const displayCode = normalized ? formatDeviceUserCode(normalized) : start.userCode;

  console.log('');
  console.log(sectionTitle('Sign in this computer'));
  console.log(definitionList([
    { label: 'Relay', value: params.serverUrl },
    { label: 'Code', value: chalk.bold(displayCode) },
  ]));
  console.log('');
  console.log(`Open this link in a browser where you are signed in to haloHive and approve code ${chalk.bold(displayCode)}:`);
  console.log(start.verificationUrlComplete);
  console.log('');
  console.log(chalk.gray('On a phone? Scan this QR code:'));
  displayQRCode(start.verificationUrlComplete);
  console.log(chalk.gray(`Prefer a password? Run ${cmd(`${CLI_LOGIN_COMMAND} --password`)} instead.`));
  console.log('');

  const noOpen = params.noOpen || readFlagEnabled(process.env.HALOHIVE_NO_BROWSER_OPEN);
  if (!noOpen && process.stdout.isTTY) {
    const opened = await (params.openBrowser ?? openBrowserDefault)(start.verificationUrlComplete).catch(() => false);
    console.log(opened ? ok('Opened your browser') : info('No browser opened. Use the link above from any browser.'));
  }

  const steps = createStepPrinter({ appearance: 'compact' });
  steps.start('Waiting for approval');
  let cancelled = false;
  const onInterrupt = (): void => {
    cancelled = true;
    steps.stop('!', 'Sign-in cancelled');
    process.exit(130);
  };
  process.on('SIGINT', onInterrupt);
  try {
    const outcome = await waitForDeviceApproval({
      serverUrl: params.serverUrl,
      deviceCode: start.deviceCode,
      intervalSeconds: start.interval,
      expiresAtMs: start.expiresAt,
      waitTimeoutMs: params.waitTimeoutMs ?? null,
      isCancelled: () => cancelled,
      fetchImpl: params.fetchImpl,
    });
    const again = `Run ${cmd(CLI_LOGIN_COMMAND)} again to get a new code.`;
    switch (outcome.status) {
      case 'approved': {
        const credentials = await storeSignedInCredentials(outcome.response);
        steps.stop('✓', `Approved, signed in as ${outcome.response.account.username}`);
        return credentials;
      }
      case 'denied':
        steps.stop('x', 'The sign-in request was denied');
        console.log(chalk.gray(`  ${again}`));
        return null;
      case 'expired':
        steps.stop('x', 'The sign-in code expired');
        console.log(chalk.gray(`  ${again}`));
        return null;
      case 'timeout':
        steps.stop('!', 'Stopped waiting for the sign-in to be approved');
        console.log(chalk.gray(`  ${again}`));
        return null;
      case 'cancelled':
        return null;
    }
  } finally {
    steps.pause();
    process.off('SIGINT', onInterrupt);
  }
}

// ---------------------------------------------------------------------------
// Password
// ---------------------------------------------------------------------------

export class CliLoginError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = 'CliLoginError';
    this.code = code;
  }
}

/** Reads the whole of stdin; strips one trailing newline (`echo pw | ...`) but keeps other whitespace. */
export async function readPasswordFromStdin(stdin: NodeJS.ReadableStream = process.stdin): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of stdin) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : Buffer.from(chunk as Uint8Array));
  }
  return Buffer.concat(chunks).toString('utf8').replace(/\r?\n$/u, '');
}

export type PasswordLoginParams = Readonly<{
  serverUrl: string;
  username?: string | null;
  passwordFromStdin?: boolean;
  fetchImpl?: PasswordAuthFetch;
  /** Test seams. */
  readStdinPassword?: () => Promise<string>;
  promptUsername?: () => Promise<string>;
  promptPassword?: () => Promise<string>;
  interactive?: boolean;
}>;

export async function runPasswordLogin(params: PasswordLoginParams): Promise<Credentials> {
  const interactive = params.interactive ?? isInteractiveTerminal();
  let username = String(params.username ?? '').trim();
  if (!username) {
    if (!interactive) {
      throw new CliLoginError('missing-username', 'Pass --username <name> (no terminal to ask for it).');
    }
    username = (await (params.promptUsername ?? (() => promptInput('Username: ')))()).trim();
    if (!username) throw new CliLoginError('missing-username', 'A username is required.');
  }

  let password: string;
  if (params.passwordFromStdin) {
    password = await (params.readStdinPassword ?? (() => readPasswordFromStdin()))();
  } else {
    if (!interactive) {
      throw new CliLoginError('missing-password', 'No terminal to ask for the password. Pipe it in with --password-stdin.');
    }
    password = await (params.promptPassword ?? (() => promptSecretInput('Password: ')))();
  }
  if (!password) throw new CliLoginError('missing-password', 'A password is required.');

  try {
    const response = await loginWithPasswordRequest({
      serverUrl: params.serverUrl,
      username,
      password,
      client: { kind: 'cli', label: readCliSessionLabel() },
      fetchImpl: params.fetchImpl,
    });
    return await storeSignedInCredentials(response);
  } catch (error) {
    if (error instanceof CliAuthApiError) {
      switch (error.code) {
        case 'invalid-credentials':
          throw new CliLoginError('invalid-credentials', 'Wrong username or password.');
        case 'account-disabled':
          throw new CliLoginError('account-disabled', 'This account is disabled. Ask an admin to re-enable it.');
        case 'setup-required':
          throw new CliLoginError('setup-required', 'This relay has no accounts yet. Open it in a browser to create the admin account first.');
        case 'network':
          throw new CliLoginError('network', `Couldn't reach the relay at ${params.serverUrl}: ${error.message}`);
        default:
          if (error.status === 429) throw new CliLoginError('rate-limited', 'Too many sign-in attempts. Wait a minute and try again.');
          throw new CliLoginError(error.code, `Sign-in failed: ${error.message}`);
      }
    }
    throw error;
  }
}
