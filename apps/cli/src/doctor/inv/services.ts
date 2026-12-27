import { resolveDaemonServiceCliRuntimeFromEnv, resolveDaemonServiceInventoryEntries } from '@/daemon/service/cli';

import { getReleaseRingCatalogEntry } from '@halohive/release-runtime/releaseRings';
import type { DoctorSnapshot } from '@halohive/protocol';

type HaloHiveServices = NonNullable<NonNullable<DoctorSnapshot['services']>['halohive']>;
type HaloHiveService = HaloHiveServices['services'][number];

function resolveBackend(params: Readonly<{
  platform: HaloHiveService['platform'];
  scope: HaloHiveService['scope'];
}>): HaloHiveService['backend'] {
  if (params.platform === 'darwin') {
    return 'launchd';
  }
  if (params.platform === 'linux') {
    return params.scope === 'system' ? 'systemd-system' : 'systemd-user';
  }
  return params.scope === 'system' ? 'schtasks-system' : 'schtasks-user';
}

export async function readDoctorServices(): Promise<HaloHiveServices> {
  const runtime = resolveDaemonServiceCliRuntimeFromEnv({
    mode: 'user',
  });
  const services = await resolveDaemonServiceInventoryEntries({
    runtime,
    includeAllModes: runtime.platform === 'linux',
  });

  return {
    services: services.map((service) => {
      const scope = service.mode === 'system' ? 'system' : 'user';
      return {
        id: service.path,
        serviceType: service.serviceType,
        platform: service.platform,
        backend: resolveBackend({
          platform: service.platform,
          scope,
        }),
        label: service.label,
        verification: service.installed ? 'verified' : 'candidate',
        targetMode: service.targetMode,
        ring: getReleaseRingCatalogEntry(service.ring).publicLabel,
        instanceId: String(service.serverId ?? '').trim() || null,
        scope,
        definitionPath: service.path,
        executablePath: null,
        serverUrl: null,
        publicServerUrl: null,
        installed: service.installed,
        running: service.running,
        configuredCliVersion: service.configuredCliVersion,
        runningCliVersion: service.runningCliVersion,
      };
    }),
  };
}
