import chalk from 'chalk';
import { existsSync, rmSync } from 'node:fs';

import { cmd, neutral, ok, warn } from '@halohive/cli-common/output';

import {
  clearCredentials,
  readCredentials,
  updateSettings,
} from '@/persistence';
import { configuration } from '@/configuration';
import { isDaemonStopIncompleteError, stopDaemon } from '@/daemon/controlClient';
import { stopAllDaemonsBestEffort } from '@/daemon/multiDaemon';
import { promptConfirmYesNo } from '@/terminal/prompts/promptConfirmYesNo';
import { logoutAuthSessionRequest } from '@/auth/passwordAuthApi';
import { clearServerScopedAuthStateInSettings } from './clearServerScopedAuthState';

/** How long sign-out waits for the relay to revoke the session before going ahead locally. */
const SERVER_LOGOUT_TIMEOUT_MS = 3_000;

/**
 * Best effort: revoke this computer's session on the relay so the token stops working elsewhere too.
 * Never throws and never blocks local sign-out for long (offline relay, old relay, revoked token).
 */
async function revokeServerSessionBestEffort(token: string): Promise<'revoked' | 'skipped'> {
  try {
    await logoutAuthSessionRequest({
      serverUrl: configuration.apiServerUrl,
      token,
      timeoutMs: SERVER_LOGOUT_TIMEOUT_MS,
    });
    return 'revoked';
  } catch {
    return 'skipped';
  }
}

export async function handleAuthLogout(args: string[]): Promise<void> {
  const logoutAll = args.includes('--all');
  const happyDir = configuration.happyHomeDir;
  const targetServerId = configuration.activeServerId;

  const credentials = await readCredentials().catch(() => null);
  if (!logoutAll) {
    if (!credentials) {
      console.log(neutral('Not signed in'));
      return;
    }
  }

  console.log(warn(logoutAll
    ? 'This signs you out of haloHive on all relays and removes local data'
    : `This signs you out of haloHive for relay ${targetServerId}`));
  console.log(chalk.gray('  You will need to sign in again to use haloHive.'));

  const confirmed = await promptConfirmYesNo(
    logoutAll ? 'Sign out everywhere and delete local data?' : 'Sign out?',
    { default: 'no' },
  );

  if (confirmed) {
    // Revoke after the daemon is stopped (so it doesn't log a sign-out of its own) and before the
    // token is deleted. With --all only the active relay's session is revoked server-side; the
    // other relays' tokens are deleted locally.
    const revokeOnServer = async (): Promise<void> => {
      if (!credentials) return;
      if (await revokeServerSessionBestEffort(credentials.token) === 'skipped') {
        console.log(chalk.gray('  Could not reach the relay to end the session there; signing out locally anyway.'));
      }
    };
    try {
      if (logoutAll) {
        await stopAllDaemonsBestEffort();
        await revokeOnServer();
        if (existsSync(happyDir)) {
          rmSync(happyDir, { recursive: true, force: true });
        }
      } else {
        let daemonStopIncomplete: Error | null = null;
        try {
          const stopped = await stopDaemon();
          console.log(ok(stopped.status === 'stopped' ? 'Stopped the daemon' : 'No daemon was running'));
        } catch (error) {
          if (isDaemonStopIncompleteError(error)) daemonStopIncomplete = error;
          else throw error;
        }

        await revokeOnServer();
        await clearCredentials();

        await updateSettings((settings) => {
          return clearServerScopedAuthStateInSettings(settings, targetServerId);
        });
        if (daemonStopIncomplete) throw daemonStopIncomplete;
      }

      console.log(ok('Signed out'));
      console.log(chalk.gray(`  Run ${cmd('hh auth login')} to sign in again.`));
    } catch (error) {
      throw new Error(`Failed to logout: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
    return;
  }

  console.log(neutral('Sign-out cancelled'));
}
