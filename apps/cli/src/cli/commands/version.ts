import { statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

import packageJson from '../../../package.json';
import type { CommandContext } from '@/cli/commandRegistry';
import { configuration } from '@/configuration';
import { fetchServerCliVersion, readInstalledSha256 } from './update';
import { CLI_INSTALLED_SHA256_FILE, resolveCliInstallPrefix, trimServerUrl } from './updateModel';
import { formatVersionLines } from './versionModel';

/** `hh version`: the installed build and whether the server has a newer one. */
export async function handleVersionCliCommand(_context: CommandContext): Promise<void> {
  const prefix = resolveCliInstallPrefix(process.env, homedir());
  const serverUrl = trimServerUrl(configuration.serverUrl);
  let installedAt: Date | null = null;
  try {
    installedAt = statSync(join(prefix, CLI_INSTALLED_SHA256_FILE)).mtime;
  } catch {
    installedAt = null;
  }
  const lines = formatVersionLines({
    packageVersion: packageJson.version,
    installedSha256: readInstalledSha256(prefix),
    installedAt,
    serverUrl,
    server: await fetchServerCliVersion(serverUrl),
  });
  console.log(lines.join('\n'));
}
