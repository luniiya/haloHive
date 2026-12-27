import chalk from 'chalk';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

import type { CommandContext } from '@/cli/commandRegistry';
import { configuration } from '@/configuration';
import {
  CLI_INSTALLED_SHA256_FILE,
  CLI_VERSION_ROUTE,
  decideCliUpdate,
  parseServerCliVersion,
  type ServerCliVersion,
  resolveCliInstallPrefix,
  trimServerUrl,
} from './updateModel';

function usage(): string {
  return [
    `${chalk.bold('hh update')} - install the hh build your haloHive server serves, if it is newer`,
    '',
    `  hh update          update if the server has a different build, then restart the daemon`,
    `  hh update --check  only say whether an update is available`,
  ].join('\n');
}

export function readInstalledSha256(prefix: string): string | null {
  try {
    return readFileSync(join(prefix, CLI_INSTALLED_SHA256_FILE), 'utf8');
  } catch {
    return null;
  }
}

/** `hh update`: compares the installed package with the server's (`/v1/cli/version`) and reruns its install.sh. */
export async function handleUpdateCliCommand(context: CommandContext): Promise<void> {
  const args = context.args.slice(1);
  if (args.includes('--help') || args.includes('-h')) {
    console.log(usage());
    return;
  }
  const checkOnly = args.includes('--check');
  const serverUrl = trimServerUrl(configuration.serverUrl);
  const prefix = resolveCliInstallPrefix(process.env, homedir());

  let server;
  try {
    const response = await fetch(`${serverUrl}${CLI_VERSION_ROUTE}`, { signal: AbortSignal.timeout(15_000) });
    if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
    server = parseServerCliVersion(await response.json());
    if (!server) throw new Error('unexpected answer');
  } catch (error) {
    console.error(chalk.red(`Could not ask ${serverUrl} for its hh version: ${error instanceof Error ? error.message : String(error)}`));
    process.exit(1);
  }

  const builtAt = server.builtAt ? ` (built ${new Date(server.builtAt).toLocaleString()})` : '';
  if (decideCliUpdate({ installedSha256: readInstalledSha256(prefix), server }) === 'up_to_date') {
    console.log(chalk.green(`hh is up to date with ${serverUrl}${builtAt}.`));
    return;
  }
  if (checkOnly) {
    console.log(chalk.yellow(`Update available from ${serverUrl}${builtAt}. Run: hh update`));
    return;
  }

  console.log(`Updating hh from ${serverUrl}${builtAt} ...`);
  const install = spawnSync('sh', ['-c', 'curl -fsSL "$1/install.sh" | sh', 'sh', serverUrl], {
    stdio: 'inherit',
    env: { ...process.env, HH_UPDATING: '1' },
  });
  if (install.status !== 0) {
    console.error(chalk.red('Update failed; the installed hh was left as it was.'));
    process.exit(1);
  }

  console.log('Restarting the daemon on the new build ...');
  const restart = spawnSync(join(prefix, 'bin', 'hh'), ['daemon', 'restart'], { stdio: 'inherit' });
  if (restart.status !== 0) {
    console.log(chalk.yellow('The daemon did not restart; run: hh daemon restart'));
  }
  console.log(chalk.gray('hh sessions that are already running keep the old build until you restart them.'));
}

/** The build the server serves, or null when it cannot be reached. */
export async function fetchServerCliVersion(serverUrl: string): Promise<ServerCliVersion | null> {
  try {
    const response = await fetch(`${serverUrl}${CLI_VERSION_ROUTE}`, { signal: AbortSignal.timeout(15_000) });
    return response.ok ? parseServerCliVersion(await response.json()) : null;
  } catch {
    return null;
  }
}
