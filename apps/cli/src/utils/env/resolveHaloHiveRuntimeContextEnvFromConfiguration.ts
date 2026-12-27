import { configuration } from '@/configuration';

import {
  resolveHaloHiveRuntimeContextEnv,
} from '@/utils/env/resolveHaloHiveRuntimeContextEnv';

/**
 * Resolve the authoritative haloHive runtime-context env from the process's
 * resolved `configuration` singleton.
 *
 * This is the value injected into every coding-agent subprocess at the spawn
 * seam (see `createCatalogProviderAcpRuntime`) so that shell-bridge `halohive
 * tools` invocations - and their child CLI process - read credentials from the
 * correct home dir and talk to the correct server regardless of what the agent's
 * shell tool happens to inherit.
 *
 * `configuration` has already merged env overrides with persisted server
 * selection, so this is the single resolved view; consumers do not re-resolve.
 */
export function resolveHaloHiveRuntimeContextEnvFromConfiguration(): Record<string, string> {
  return resolveHaloHiveRuntimeContextEnv({
    homeDir: configuration.happyHomeDir,
    daemonLifecycleScopeId:
      String(process.env.HALOHIVE_DAEMON_LIFECYCLE_SCOPE_ID ?? '').trim()
      || configuration.activeServerId,
    server: {
      activeServerId: configuration.activeServerId,
      canonicalServerUrl: configuration.serverUrl,
      apiServerUrl: configuration.apiServerUrl,
      webappUrl: configuration.webappUrl,
    },
  });
}
