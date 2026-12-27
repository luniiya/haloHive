/**
 * `auth request --json`: start a device sign-in request for this computer and print the code, the
 * approval link and the device code. Pair it with `auth wait --device-code <code> --json` (here) and
 * `auth approve --code <code> --json` (on a computer that is already signed in), or approve it in
 * the web UI.
 */
import { formatDeviceUserCode, normalizeDeviceUserCode } from '@halohive/protocol';

import { readCliSessionLabel } from '@/auth/cliLogin';
import { startDeviceAuthRequest } from '@/auth/passwordAuthApi';
import { writeJsonStdout } from '@/cli/output/jsonEnvelope';
import { configuration } from '@/configuration';
import { applyServerSelectionFromArgs } from '@/server/serverSelection';

export async function handleAuthRequest(argsRaw: string[]): Promise<void> {
  const args = await applyServerSelectionFromArgs(argsRaw);

  if (!args.includes('--json')) {
    console.error('Missing required flag: --json');
    process.exit(2);
  }

  const start = await startDeviceAuthRequest({
    serverUrl: configuration.apiServerUrl,
    label: readCliSessionLabel(),
  });
  const normalized = normalizeDeviceUserCode(start.userCode);

  await writeJsonStdout({
    userCode: normalized ? formatDeviceUserCode(normalized) : start.userCode,
    verificationUrl: start.verificationUrl,
    verificationUrlComplete: start.verificationUrlComplete,
    deviceCode: start.deviceCode,
    expiresAtMs: start.expiresAt,
    intervalSeconds: start.interval,
    serverId: configuration.activeServerId,
    serverUrl: configuration.serverUrl,
    next: {
      wait: 'hh auth wait --device-code <deviceCode> --json',
      approve: 'hh auth approve --code <userCode> --json',
    },
  });
}
