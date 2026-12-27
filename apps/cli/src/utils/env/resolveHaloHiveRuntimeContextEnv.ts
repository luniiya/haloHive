/**
 * Single source of truth for the non-secret haloHive runtime-context environment
 * variables that must be made *explicit* for child processes.
 *
 * These values are authoritative: they describe which haloHive home directory and
 * which server a child process should use. They are derived from an explicit,
 * already-resolved selection (the daemon's server selection, or the process's
 * resolved `configuration`) rather than relying on whatever a parent happened to
 * inherit. Consumers should let these OVERRIDE inherited env for the same keys.
 *
 * Used by:
 * - the daemon when spawning session runners (`buildSpawnChildProcessEnv`)
 * - the shell-bridge command policy when HALOHIVE_SHELL_BRIDGE_CONTEXT_ENV opts in
 *   to command-local context env for environments with stale shell startup exports
 *
 * NO secrets (access/refresh tokens, API keys, credential file contents) belong
 * here. Only home dir, active server id, daemon lifecycle scope, and resolved server/webapp URLs.
 */

export type HaloHiveRuntimeServerContext = Readonly<{
  activeServerId: string;
  /** Canonical / public-facing server URL. */
  canonicalServerUrl: string;
  /** API / local server URL (equals canonical unless it is a split local/public stack). */
  apiServerUrl: string;
  webappUrl: string;
}>;

export type ResolveHaloHiveRuntimeContextEnvInput = Readonly<{
  homeDir?: string | null;
  daemonLifecycleScopeId?: string | null;
  server?: HaloHiveRuntimeServerContext | null;
}>;

/**
 * Canonical haloHive runtime-context env keys, in a stable order. Useful for
 * callers that need to clear stale inherited values before applying the
 * authoritative selection.
 */
export const HALOHIVE_RUNTIME_CONTEXT_ENV_KEYS = [
  'HALOHIVE_HOME_DIR',
  'HALOHIVE_ACTIVE_SERVER_ID',
  'HALOHIVE_DAEMON_LIFECYCLE_SCOPE_ID',
  'HALOHIVE_SERVER_URL',
  'HALOHIVE_LOCAL_SERVER_URL',
  'HALOHIVE_PUBLIC_SERVER_URL',
  'HALOHIVE_WEBAPP_URL',
] as const;

function nonEmpty(value: string | null | undefined): string | null {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Build the canonical map of haloHive context env vars to SET.
 *
 * Keys that are not returned should be treated as absent by the caller: for a
 * non-split stack (api URL equals canonical URL) `HALOHIVE_LOCAL_SERVER_URL` and
 * `HALOHIVE_PUBLIC_SERVER_URL` are intentionally omitted, and any stale inherited
 * values for them should be cleared by the caller.
 *
 * Mirrors the daemon's child-process server-selection semantics so a
 * coding-agent subprocess receives exactly the same context the daemon gives a
 * session runner (split stacks point children at the local API while keeping the
 * public URL available for link/QR generation).
 */
export function resolveHaloHiveRuntimeContextEnv(
  input: ResolveHaloHiveRuntimeContextEnvInput,
): Record<string, string> {
  const out: Record<string, string> = {};

  const homeDir = nonEmpty(input.homeDir);
  if (homeDir) out.HALOHIVE_HOME_DIR = homeDir;

  const daemonLifecycleScopeId = nonEmpty(input.daemonLifecycleScopeId);
  if (daemonLifecycleScopeId) {
    out.HALOHIVE_DAEMON_LIFECYCLE_SCOPE_ID = daemonLifecycleScopeId;
  }

  const server = input.server;
  if (server) {
    const activeServerId = nonEmpty(server.activeServerId);
    if (activeServerId) out.HALOHIVE_ACTIVE_SERVER_ID = activeServerId;

    const canonical = nonEmpty(server.canonicalServerUrl);
    const api = nonEmpty(server.apiServerUrl);

    if (canonical && api && api !== canonical) {
      out.HALOHIVE_PUBLIC_SERVER_URL = canonical;
      out.HALOHIVE_LOCAL_SERVER_URL = api;
      out.HALOHIVE_SERVER_URL = api;
    } else if (canonical) {
      out.HALOHIVE_SERVER_URL = canonical;
    } else if (api) {
      out.HALOHIVE_SERVER_URL = api;
    }

    const webapp = nonEmpty(server.webappUrl);
    if (webapp) out.HALOHIVE_WEBAPP_URL = webapp;
  }

  return out;
}
