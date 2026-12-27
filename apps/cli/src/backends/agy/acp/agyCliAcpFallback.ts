import { accessSync, constants as fsConstants, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { delimiter, join } from 'node:path';

// The standalone `agy` CLI ships the same ACP server as `agy acp`, and that signs in with the
// CLI's own login. Google's pinned agy-acp-server keeps a separate credential store
// (~/.gemini/antigravity-acp), empty on a machine where the user only ran `agy`, so every turn
// failed with "Authentication required". Whenever the CLI is installed we launch `agy acp`.
// Without the CLI we keep the managed server, except on linux-x64 CPUs without AVX
// (Celeron/Atom), where that build aborts ("compiled with avx enabled, but this feature is not
// available"). HALOHIVE_AGY_ACP=managed forces the managed server.

export type AgyCliAcpFallback =
  | Readonly<{ kind: 'none' }>
  | Readonly<{ kind: 'cli'; command: string; args: readonly string[] }>
  | Readonly<{ kind: 'missing'; errorMessage: string }>;

export function cpuInfoHasAvx(cpuinfo: string): boolean {
  return cpuinfo.split('\n').some((line) =>
    /^flags\s*:/.test(line) && line.split(':')[1]!.trim().split(/\s+/).includes('avx'));
}

export function resolveAgyCliAcpFallback(params: Readonly<{
  platform: string;
  arch: string;
  cpuinfo: string | null;
  envPath: string | undefined;
  homeDir: string;
  isExecutable: (path: string) => boolean;
  forceManaged?: boolean;
}>): AgyCliAcpFallback {
  if (params.forceManaged || (params.platform !== 'linux' && params.platform !== 'darwin')) return { kind: 'none' };

  const dirs = String(params.envPath ?? '').split(delimiter).map((d) => d.trim()).filter(Boolean);
  const candidates = [...dirs.map((d) => join(d, 'agy')), join(params.homeDir, '.local', 'bin', 'agy')];
  const command = candidates.find((c) => params.isExecutable(c));
  if (command) return { kind: 'cli', command, args: ['acp'] };

  // No CLI: the managed server is the path, unless this CPU cannot run it. Unknown CPU info keeps it too.
  if (params.platform !== 'linux' || params.arch !== 'x64' || params.cpuinfo === null || cpuInfoHasAvx(params.cpuinfo)) {
    return { kind: 'none' };
  }
  return {
    kind: 'missing',
    errorMessage: 'This CPU has no AVX, so the bundled Antigravity ACP server cannot run here. '
      + 'Install the Antigravity CLI (curl -fsSL https://antigravity.google/cli/install.sh | bash) and try again.',
  };
}

function isExecutable(path: string): boolean {
  try {
    accessSync(path, fsConstants.X_OK);
    return true;
  } catch {
    return false;
  }
}

function readCpuInfo(): string | null {
  try {
    return readFileSync('/proc/cpuinfo', 'utf8');
  } catch {
    return null;
  }
}

export function detectAgyCliAcpFallback(env: NodeJS.ProcessEnv = process.env): AgyCliAcpFallback {
  return resolveAgyCliAcpFallback({
    platform: process.platform,
    arch: process.arch,
    cpuinfo: process.platform === 'linux' ? readCpuInfo() : null,
    envPath: env.PATH ?? process.env.PATH,
    homeDir: homedir(),
    isExecutable,
    forceManaged: (env.HALOHIVE_AGY_ACP ?? process.env.HALOHIVE_AGY_ACP) === 'managed',
  });
}
