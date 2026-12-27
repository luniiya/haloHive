import { decideCliUpdate, type ServerCliVersion } from '@/cli/commands/updateModel';

/** First check a few minutes after the daemon starts, then every half hour. */
export const AUTO_UPDATE_FIRST_CHECK_MS = 3 * 60_000;
export const AUTO_UPDATE_INTERVAL_MS = 30 * 60_000;
/** A build whose install failed is tried again only after this long (no install loop every tick). */
export const AUTO_UPDATE_RETRY_AFTER_FAILURE_MS = 6 * 60 * 60_000;

export type AutoUpdateAttempt = Readonly<{ sha256: string; at: number }>;

export type AutoUpdateDecision = 'disabled' | 'not_installed' | 'up_to_date' | 'retry_later' | 'update';

/**
 * Whether the daemon should install the server's hh build now. Only an install.sh install updates
 * itself (a dev checkout never does), and the same build is not retried right after an attempt.
 */
export function decideAutoUpdate(params: Readonly<{
  enabled: boolean;
  runningFromInstall: boolean;
  installedSha256: string | null;
  server: ServerCliVersion;
  lastAttempt: AutoUpdateAttempt | null;
  now: number;
}>): AutoUpdateDecision {
  if (!params.enabled) return 'disabled';
  if (!params.runningFromInstall) return 'not_installed';
  if (decideCliUpdate({ installedSha256: params.installedSha256, server: params.server }) === 'up_to_date') return 'up_to_date';
  const last = params.lastAttempt;
  if (last && last.sha256 === params.server.sha256 && params.now - last.at < AUTO_UPDATE_RETRY_AFTER_FAILURE_MS) {
    return 'retry_later';
  }
  return 'update';
}

/** Whether this process runs from the install.sh prefix (its entry script lives under it). */
export function runsFromInstallPrefix(entryScript: string | undefined, prefix: string): boolean {
  if (!entryScript) return false;
  const base = prefix.replace(/\/+$/, '');
  return entryScript === base || entryScript.startsWith(`${base}/`);
}
