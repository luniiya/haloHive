/**
 * `auth wait --device-code <code> --json`: wait for a request from `auth request --json` to be
 * approved, then write this computer's credentials and machine id.
 */
import { CLI_LOGIN_COMMAND, storeSignedInCredentials, waitForDeviceApproval } from '@/auth/cliLogin';
import { writeJsonStdout } from '@/cli/output/jsonEnvelope';
import { configuration } from '@/configuration';
import { readCredentials } from '@/persistence';
import { applyServerSelectionFromArgs } from '@/server/serverSelection';
import { ensureMachineIdForCredentials } from '@/ui/auth';

import { readFlagValue, readWaitTimeoutMs } from './headlessFlags';

/** Server default when the caller didn't keep the interval from `auth request`. */
const DEFAULT_INTERVAL_SECONDS = 5;

export async function handleAuthWait(argsRaw: string[]): Promise<void> {
  const args = await applyServerSelectionFromArgs(argsRaw);

  if (!args.includes('--json')) {
    console.error('Missing required flag: --json');
    process.exit(2);
  }
  const deviceCode = readFlagValue(args, '--device-code');
  if (!deviceCode) {
    console.error('Missing required flag: --device-code <deviceCode> (from "hh auth request --json")');
    process.exit(2);
  }
  let waitTimeoutMs: number | null;
  try {
    waitTimeoutMs = readWaitTimeoutMs(args);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(2);
  }

  // Already signed in: stay idempotent for scripts. `--replace-existing` claims the request anyway
  // (switches account; other accounts' machine ids are kept).
  const existing = args.includes('--replace-existing') ? null : await readCredentials();
  if (existing) {
    const { machineId } = await ensureMachineIdForCredentials(existing);
    await writeJsonStdout({
      success: true,
      alreadySignedIn: true,
      token: existing.token,
      encryptionType: existing.encryption?.type ?? 'tokenOnly',
      accountId: existing.account?.id ?? null,
      username: existing.account?.username ?? null,
      machineId,
    });
    return;
  }

  const outcome = await waitForDeviceApproval({
    serverUrl: configuration.apiServerUrl,
    deviceCode,
    intervalSeconds: DEFAULT_INTERVAL_SECONDS,
    // The server answers `expired_token` once the request is gone, so no local deadline is needed.
    expiresAtMs: Number.POSITIVE_INFINITY,
    waitTimeoutMs,
  });

  const again = `Run \`hh auth request --json\` (or \`${CLI_LOGIN_COMMAND}\`) again.`;
  switch (outcome.status) {
    case 'approved': {
      const credentials = await storeSignedInCredentials(outcome.response);
      const { machineId } = await ensureMachineIdForCredentials(credentials);
      await writeJsonStdout({
        success: true,
        token: credentials.token,
        encryptionType: 'tokenOnly',
        accountId: outcome.response.account.id,
        username: outcome.response.account.username,
        machineId,
      });
      return;
    }
    case 'denied':
      console.error(`The sign-in request was denied. ${again}`);
      process.exit(1);
    case 'expired':
      console.error(`The sign-in request expired. ${again}`);
      process.exit(1);
    case 'timeout':
    case 'cancelled':
      console.error('Stopped waiting before the sign-in request was approved. Run the same `auth wait` again to keep waiting.');
      process.exit(1);
  }
}
