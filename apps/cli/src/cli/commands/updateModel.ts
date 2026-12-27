import { join } from 'node:path';

/** Mirrors the server's install.sh: where `hh` is installed and the file holding the installed package's sha256. */
export const CLI_INSTALLED_SHA256_FILE = 'installed.sha256';
export const CLI_VERSION_ROUTE = '/v1/cli/version';

export function resolveCliInstallPrefix(env: NodeJS.ProcessEnv, homeDir: string): string {
  const explicit = String(env.HALOHIVE_CLI_PREFIX ?? '').trim();
  return explicit || join(homeDir, '.halohive', 'cli');
}

export type ServerCliVersion = Readonly<{ sha256: string; builtAt: number | null }>;

export function parseServerCliVersion(body: unknown): ServerCliVersion | null {
  const sha256 = (body as { sha256?: unknown } | null)?.sha256;
  if (typeof sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(sha256)) return null;
  const builtAt = (body as { builtAt?: unknown }).builtAt;
  return { sha256, builtAt: typeof builtAt === 'number' && Number.isFinite(builtAt) ? builtAt : null };
}

/** An install without a recorded sha256 predates `hh update`, so it is treated as out of date. */
export function decideCliUpdate(params: Readonly<{ installedSha256: string | null; server: ServerCliVersion }>): 'up_to_date' | 'update' {
  const installed = params.installedSha256?.trim().toLowerCase() || null;
  return installed === params.server.sha256 ? 'up_to_date' : 'update';
}

export function trimServerUrl(url: string): string {
  return url.trim().replace(/\/+$/, '');
}
