import { STANDARD_MANAGED_CLI_RELEASE_CHANNEL_ENV_KEYS } from '@halohive/cli-common/firstPartyRuntime';

import { stripNestedSessionDetectionEnv } from '@/utils/processEnv/stripNestedSessionDetectionEnv';
import {
  HALOHIVE_RUNTIME_CONTEXT_ENV_KEYS,
  resolveHaloHiveRuntimeContextEnv,
  type HaloHiveRuntimeServerContext,
} from '@/utils/env/resolveHaloHiveRuntimeContextEnv';
import { resolveStackProcessKindOverrideForSessionSpawn } from './resolveStackProcessKindOverrideForSessionSpawn';
import { MACHINE_SESSION_FORWARD_ENV_KEY } from './selectMachineSessionEnvironment';
import { HALOHIVE_SPAWN_EXPLICIT_ENV_KEYS_JSON_ENV_VAR } from './spawnExplicitEnvKeysMarker';
import { isAllowedExactEnvKey } from '@/utils/env/isAllowedExactEnvKey';

type ChildServerSelectionEnv = HaloHiveRuntimeServerContext;

const DAEMON_ONLY_ENV_KEYS = [
  'HALOHIVE_DAEMON_EXECUTION_GENERATION_V1',
  'HALOHIVE_SESSION_AUTOSTART_DAEMON',
  'HALOHIVE_DAEMON_RUNTIME_ID',
  'HALOHIVE_DAEMON_STARTUP_SOURCE',
  'HALOHIVE_DAEMON_TAKEOVER',
  // Old runner snapshots and terminal servers can outlive the daemon upgrade.
  'HALOHIVE_DAEMON_SPAWN_SELF_MIGRATE_CGROUP',
  // The desktop management marker a service definition hands its daemon.
  'HALOHIVE_DAEMON_SERVICE_MANAGED_BY',
  'HALOHIVE_DAEMON_SERVICE_BUNDLE_ID',
] as const;

export const DAEMON_DECIDED_CHILD_ENV_KEYS = [
  ...HALOHIVE_RUNTIME_CONTEXT_ENV_KEYS,
  ...STANDARD_MANAGED_CLI_RELEASE_CHANNEL_ENV_KEYS,
  ...DAEMON_ONLY_ENV_KEYS,
  MACHINE_SESSION_FORWARD_ENV_KEY,
  HALOHIVE_SPAWN_EXPLICIT_ENV_KEYS_JSON_ENV_VAR,
] as const;

export function buildSpawnChildProcessEnv(params: {
  processEnv: NodeJS.ProcessEnv;
  extraEnv: Record<string, string | undefined>;
  homeDir?: string;
  serverSelectionEnv?: ChildServerSelectionEnv;
}): NodeJS.ProcessEnv {
  const extraKeys = new Set(Object.keys(params.extraEnv));
  const baseEnv = process.platform === 'win32'
    ? Object.fromEntries(Object.entries(params.processEnv).filter(([key]) => !isAllowedExactEnvKey(key, extraKeys)))
    : params.processEnv;
  const env = stripNestedSessionDetectionEnv({ ...baseEnv, ...params.extraEnv });
  for (const key of DAEMON_ONLY_ENV_KEYS) delete env[key];
  for (const key of Object.keys(env)) {
    if (key.toUpperCase() === MACHINE_SESSION_FORWARD_ENV_KEY) delete env[key];
    if (key.toUpperCase() === HALOHIVE_SPAWN_EXPLICIT_ENV_KEYS_JSON_ENV_VAR) delete env[key];
  }
  const explicitEnvKeys = params.extraEnv[HALOHIVE_SPAWN_EXPLICIT_ENV_KEYS_JSON_ENV_VAR];
  if (explicitEnvKeys !== undefined) env[HALOHIVE_SPAWN_EXPLICIT_ENV_KEYS_JSON_ENV_VAR] = explicitEnvKeys;
  const stackProcessKindOverride = resolveStackProcessKindOverrideForSessionSpawn(env);

  // Stack-spawned session runners are headless: their file log is the ONLY forensic artifact
  // (session-exit records reference it and crashed-log retention preserves it). Product session
  // processes retain the logger's default 'info' level; stack context keeps runner forensics.
  // Explicit operator overrides always win.
  if (
    String(env.HALOHIVE_LOG_LEVEL ?? '').trim().length === 0 &&
    stackProcessKindOverride.HALOHIVE_STACK_PROCESS_KIND === 'session'
  ) {
    env.HALOHIVE_LOG_LEVEL = 'debug';
  }

  delete env.HALOHIVE_STACK_PROCESS_KIND;
  Object.assign(env, stackProcessKindOverride);
  Object.assign(env, resolveHaloHiveRuntimeContextEnv({ homeDir: params.homeDir }));

  if (params.serverSelectionEnv) {
    // Clear any stale inherited split URLs, then apply the authoritative selection
    // via the shared runtime-context resolver (single source of truth shared with
    // the coding-agent spawn seam). For a non-split stack the resolver omits the
    // local/public URLs, so they must be cleared here first.
    delete env.HALOHIVE_PUBLIC_SERVER_URL;
    delete env.HALOHIVE_LOCAL_SERVER_URL;
    Object.assign(env, resolveHaloHiveRuntimeContextEnv({
      // Older stack daemons used the stable active-server id for both credentials and daemon
      // lifecycle. Promote that already-resolved daemon selection for children when the explicit
      // lifecycle variable is absent; current daemons keep the two scopes independent.
      daemonLifecycleScopeId:
        String(params.processEnv.HALOHIVE_DAEMON_LIFECYCLE_SCOPE_ID ?? '').trim()
        || params.serverSelectionEnv.activeServerId,
      server: params.serverSelectionEnv,
    }));
  }

  return env;
}
