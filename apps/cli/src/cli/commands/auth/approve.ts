/**
 * `auth approve --code <BCDF-GHJK> --json [--deny]`: approve (or deny) another computer's sign-in
 * request with this computer's credentials. The new computer joins the account signed in here.
 */
import { normalizeDeviceUserCode } from '@halohive/protocol';

import { CLI_LOGIN_COMMAND } from '@/auth/cliLogin';
import { approveDeviceAuthRequest, CliAuthApiError } from '@/auth/passwordAuthApi';
import { writeJsonStdout } from '@/cli/output/jsonEnvelope';
import { configuration } from '@/configuration';
import { readCredentials } from '@/persistence';
import { applyServerSelectionFromArgs } from '@/server/serverSelection';

import { readFlagValue } from './headlessFlags';

function describeApproveError(error: unknown): string {
  if (!(error instanceof CliAuthApiError)) return error instanceof Error ? error.message : String(error);
  switch (error.code) {
    case 'not-found':
      return 'No pending sign-in request has that code. Check the code or ask for a new one.';
    case 'expired':
      return 'That sign-in request expired. Ask for a new code.';
    case 'already-decided':
      return 'That sign-in request was already approved or denied.';
    case 'network':
      return `Couldn't reach the relay at ${configuration.apiServerUrl}: ${error.message}`;
    default:
      if (error.status === 401) return `This computer's sign-in is no longer valid. Run \`${CLI_LOGIN_COMMAND}\` first.`;
      return `Failed to decide the sign-in request: ${error.message}`;
  }
}

export async function handleAuthApprove(argsRaw: string[]): Promise<void> {
  const args = await applyServerSelectionFromArgs(argsRaw);

  if (!args.includes('--json')) {
    console.error('Missing required flag: --json');
    process.exit(2);
  }
  const codeRaw = readFlagValue(args, '--code');
  if (!codeRaw) {
    console.error('Missing required flag: --code <code> (the code shown by "hh auth login" or "auth request")');
    process.exit(2);
  }
  const userCode = normalizeDeviceUserCode(codeRaw);
  if (!userCode) {
    console.error(`Invalid --code value: ${codeRaw}`);
    process.exit(2);
  }

  const credentials = await readCredentials();
  if (!credentials) {
    console.error(`This computer is not signed in. Run \`${CLI_LOGIN_COMMAND}\` first.`);
    process.exit(1);
  }

  const decision = args.includes('--deny') ? 'deny' : 'approve';
  try {
    const info = await approveDeviceAuthRequest({
      serverUrl: configuration.apiServerUrl,
      token: credentials.token,
      userCode,
      decision,
    });
    await writeJsonStdout({
      success: true,
      decision,
      request: { userCode: info.userCode, kind: info.kind, label: info.label ?? null, state: info.state },
    });
  } catch (error) {
    console.error(describeApproveError(error));
    process.exit(1);
  }
}
