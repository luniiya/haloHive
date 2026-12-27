import { spawn } from 'node:child_process';
import { mkdirSync, openSync, readFileSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

import {
  CLI_INSTALLED_SHA256_FILE,
  CLI_VERSION_ROUTE,
  parseServerCliVersion,
  resolveCliInstallPrefix,
  trimServerUrl,
} from '@/cli/commands/updateModel';
import { readAutoUpdateEnabled } from '@/settings/machineConfig';

import {
  AUTO_UPDATE_FIRST_CHECK_MS,
  AUTO_UPDATE_INTERVAL_MS,
  decideAutoUpdate,
  runsFromInstallPrefix,
  type AutoUpdateAttempt,
} from './autoUpdateModel';

type Log = Readonly<{ info: (msg: string) => void; warn: (msg: string, error?: unknown) => void }>;

function readText(path: string): string | null {
  try {
    return readFileSync(path, 'utf8');
  } catch {
    return null;
  }
}

function realEntry(): string | undefined {
  try {
    return process.argv[1] ? realpathSync(process.argv[1]) : undefined;
  } catch {
    return process.argv[1];
  }
}

/**
 * `[update] auto` in config.toml (on by default): every half hour the daemon asks its server for
 * the hh build it serves and, when it differs from the installed one, runs install.sh and
 * `hh daemon restart` in a detached process (it outlives this daemon). Running sessions keep going.
 * Output goes to <logsDir>/auto-update.log. Returns a stop function.
 */
export function startCliAutoUpdate(params: Readonly<{ serverUrl: string; logsDir: string; log: Log }>): () => void {
  const serverUrl = trimServerUrl(params.serverUrl);
  const prefix = resolveCliInstallPrefix(process.env, homedir());
  let lastAttempt: AutoUpdateAttempt | null = null;
  let stopped = false;

  const check = async () => {
    if (stopped || !readAutoUpdateEnabled()) return;
    let server;
    try {
      const res = await fetch(`${serverUrl}${CLI_VERSION_ROUTE}`, { signal: AbortSignal.timeout(15_000) });
      if (!res.ok) return;
      server = parseServerCliVersion(await res.json());
    } catch {
      return; // offline or server down: try at the next tick
    }
    if (!server || stopped) return;
    const decision = decideAutoUpdate({
      enabled: true,
      runningFromInstall: runsFromInstallPrefix(realEntry(), realpathOr(prefix)),
      installedSha256: readText(join(prefix, CLI_INSTALLED_SHA256_FILE)),
      server,
      lastAttempt,
      now: Date.now(),
    });
    if (decision !== 'update') return;
    lastAttempt = { sha256: server.sha256, at: Date.now() };
    try {
      mkdirSync(params.logsDir, { recursive: true });
      const out = openSync(join(params.logsDir, 'auto-update.log'), 'a');
      const child = spawn(
        'sh',
        ['-c', 'date; curl -fsSL "$1/install.sh" | sh && "$2" daemon restart', 'sh', serverUrl, join(prefix, 'bin', 'hh')],
        { detached: true, stdio: ['ignore', out, out], env: { ...process.env, HH_UPDATING: '1' } },
      );
      child.unref();
      params.log.info(`[AUTO UPDATE] installing the hh build ${server.sha256.slice(0, 12)} from ${serverUrl}`);
    } catch (error) {
      params.log.warn('[AUTO UPDATE] could not start the update', error);
    }
  };

  const first = setTimeout(() => void check(), AUTO_UPDATE_FIRST_CHECK_MS);
  const every = setInterval(() => void check(), AUTO_UPDATE_INTERVAL_MS);
  first.unref?.();
  every.unref?.();
  return () => {
    stopped = true;
    clearTimeout(first);
    clearInterval(every);
  };
}

function realpathOr(path: string): string {
  try {
    return realpathSync(path);
  } catch {
    return path;
  }
}
