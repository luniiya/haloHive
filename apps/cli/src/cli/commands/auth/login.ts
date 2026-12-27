import chalk from 'chalk';
import { cmd, definitionList, errorFrame, fail, ok, warn } from '@halohive/cli-common/output';
import os from 'node:os';

import { clearCredentials, clearMachineId } from '@/persistence';
import { resolveActiveServerAuthReadiness } from '@/auth/resolveActiveServerAuthReadiness';
import { authAndSetupMachineIfNeeded } from '@/ui/auth';
import { stopDaemon } from '@/daemon/controlClient';
import { logger } from '@/ui/logger';
import { applyServerSelectionFromArgs } from '@/server/serverSelection';
import { reconcileDefaultFollowingBackgroundServicesAfterAuthentication } from '../backgroundServiceFollowUp';

import { resolveAuthMethodFlag, resolveLoginPasswordFlags } from './methodFlag';

/**
 * `--wait-timeout <seconds>`: how long to keep this terminal waiting for the
 * sign-in to be approved.
 *
 * For callers that have to give the terminal back - `hh setup` runs this
 * command with inherited stdio - an unbounded wait is a terminal nobody can
 * reclaim. Omitted, the wait lasts until the code expires on the relay.
 */
function readWaitTimeoutSecondsFlag(args: readonly string[]): number | null {
  const index = args.indexOf('--wait-timeout');
  if (index < 0) return null;
  const raw = String(args[index + 1] ?? '').trim();
  const seconds = Number.parseInt(raw, 10);
  if (!Number.isFinite(seconds) || seconds <= 0) {
    console.error(fail(`--wait-timeout needs a positive number of seconds, for example ${cmd('--wait-timeout 300')}.`));
    process.exit(1);
  }
  return seconds;
}

export async function handleAuthLogin(args: string[]): Promise<void> {
  args = await applyServerSelectionFromArgs(args);

  const callerIntent = args.includes('--no-daemon-start') ? 'setup-managed' : 'standalone';
  const forceAuth = args.includes('--force') || args.includes('-f');
  const noOpen = args.includes('--no-open') || args.includes('--no-browser') || args.includes('--no-browser-open');
  const waitTimeoutSeconds = readWaitTimeoutSecondsFlag(args);
  let method: 'device' | 'password' | null = null;
  let passwordFlags: ReturnType<typeof resolveLoginPasswordFlags>;
  try {
    method = resolveAuthMethodFlag(args);
    passwordFlags = resolveLoginPasswordFlags(args);
  } catch (error) {
    console.error(fail(error instanceof Error ? error.message : 'Invalid sign-in flags'));
    process.exit(1);
  }
  if (passwordFlags.password) method = 'password';
  if (method) process.env.HALOHIVE_AUTH_METHOD = method;
  if (passwordFlags.username) process.env.HALOHIVE_AUTH_USERNAME = passwordFlags.username;
  if (passwordFlags.passwordStdin) process.env.HALOHIVE_AUTH_PASSWORD_STDIN = '1';

  if (noOpen) {
    process.env.HALOHIVE_NO_BROWSER_OPEN = '1';
  }

  if (waitTimeoutSeconds !== null) {
    process.env.HALOHIVE_AUTH_WAIT_TIMEOUT_MS = String(waitTimeoutSeconds * 1000);
  }

  if (forceAuth) {
    console.log(warn('Signing in again from scratch'));
    console.log(chalk.gray('  Clears the stored credentials and machine ID, stops the daemon, then signs in and registers this computer again.\n'));

    logger.debug('Stopping daemon for force auth...');
    const stopped = await stopDaemon();
    console.log(ok(stopped.status === 'stopped' ? 'Stopped the daemon' : 'No daemon was running'));

    await clearCredentials();
    console.log(ok('Cleared credentials'));

    await clearMachineId({ preserveReplacementCandidate: true, replacementReason: 'reauth' });
    console.log(ok('Cleared machine ID'));

    console.log('');
  }

  if (!forceAuth) {
    // Same readiness question `auth status` answers, asked through the same
    // owner: stored bytes alone cannot tell a usable sign-in from a rejected one.
    const readiness = await resolveActiveServerAuthReadiness();
    let existingCreds = readiness.credentials;

    if (readiness.unusableReason === 'credentials-rejected') {
      console.log(warn('The selected relay rejected the stored credentials (signed out or revoked)'));
      console.log(chalk.gray('  Clearing them before signing in again.\n'));
      logger.debug('Stopping daemon before auth repair...');
      const stopped = await stopDaemon();
      console.log(ok(stopped.status === 'stopped' ? 'Stopped the daemon' : 'No daemon was running'));
      await clearCredentials();
      await clearMachineId({ preserveReplacementCandidate: true, replacementReason: 'reauth' });
      existingCreds = null;
    }

    if (existingCreds && readiness.credentialState === 'unknown') {
      console.log(warn('The selected relay did not answer, so the stored sign-in could not be verified'));
      console.log(chalk.gray('  Stored credentials were kept unchanged.'));
      if (readiness.machineRegistered && callerIntent === 'standalone') {
        console.log(chalk.gray('  Retry this command when the relay is available.'));
        return;
      }
      console.log(chalk.gray('  Machine registration will be retried with the stored credential.\n'));
    }

    if (
      existingCreds
      && readiness.credentialState === 'valid'
      && readiness.machineRegistered
      && callerIntent === 'standalone'
    ) {
      const username = readiness.validatedAccountLabel ?? existingCreds.account?.username ?? null;
      console.log(ok(username ? `Already signed in as ${username}` : 'Already signed in'));
      console.log(definitionList([
        { label: 'Machine ID', value: String(readiness.machineId) },
        { label: 'Host', value: os.hostname() },
      ], { indent: '  ' }));
      console.log(chalk.gray(`  Use ${cmd('hh auth login --force')} to sign in again.`));
      return;
    }

    if (existingCreds && !readiness.machineRegistered) {
      console.log(warn('Signed in, but this computer is not registered yet'));
      console.log(chalk.gray('  Registering it now.\n'));
    }
  }

  try {
    const result = await authAndSetupMachineIfNeeded({ callerIntent });
    console.log(ok('Signed in'));
    console.log(definitionList([{ label: 'Machine ID', value: result.machineId }], { indent: '  ' }));
    const backgroundServiceReady = await reconcileDefaultFollowingBackgroundServicesAfterAuthentication();
    if (!backgroundServiceReady && callerIntent === 'setup-managed') {
      process.exitCode = 1;
    }
  } catch (error) {
    console.error(errorFrame('Sign-in failed', [error instanceof Error ? error.message : 'Unknown error']));
    process.exit(1);
  }
}
