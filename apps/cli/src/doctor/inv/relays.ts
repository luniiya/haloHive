import { createRelayHostEngine } from '@halohive/cli-common/relayHost';
import type { DoctorSnapshot } from '@halohive/protocol';

type HaloHiveRelays = NonNullable<NonNullable<DoctorSnapshot['relays']>['halohive']>;
type HaloHiveRelay = HaloHiveRelays['relays'][number];
type RelayRing = HaloHiveRelay['ring'];
type RelayScope = HaloHiveRelay['scope'];

const RELAY_RINGS: readonly RelayRing[] = ['stable', 'preview', 'dev'];
const RELAY_SCOPES: readonly RelayScope[] = ['user', 'system'];

const relayHostEngine = createRelayHostEngine({
  installRemoteComponent: async () => {
    throw new Error('Remote component installation is not required for doctor relay inventory');
  },
  resolveRemoteReleaseTarget: async () => {
    throw new Error('Remote relay inventory is not supported in doctor');
  },
  runRemoteText: async () => {
    throw new Error('Remote relay inventory is not supported in doctor');
  },
  copyLocalDirectoryToRemote: async () => {
    throw new Error('Remote relay inventory is not supported in doctor');
  },
});

function shouldIncludeRelay(entry: Readonly<{
  installed: boolean;
  serviceActive: HaloHiveRelay['serviceActive'];
  serviceEnabled: HaloHiveRelay['serviceEnabled'];
  warnings?: HaloHiveRelay['warnings'];
}>): boolean {
  return entry.installed
    || entry.serviceActive !== null
    || entry.serviceEnabled !== null
    || Boolean(entry.warnings?.length);
}

export async function readDoctorRelays(): Promise<HaloHiveRelays> {
  const relays: HaloHiveRelay[] = [];

  for (const ring of RELAY_RINGS) {
    for (const scope of RELAY_SCOPES) {
      const status = await relayHostEngine.readStatus({
        target: { kind: 'local' },
        channel: ring,
        mode: scope,
      });

      const entry: HaloHiveRelay = {
        id: `${ring}:${scope}`,
        ring,
        scope,
        installed: status.installed,
        version: status.version,
        relayUrl: status.baseUrl,
        healthy: typeof status.healthy === 'boolean' ? status.healthy : null,
        serviceActive: status.service.active,
        serviceEnabled: status.service.enabled,
        ...(status.warnings && status.warnings.length > 0 ? { warnings: [...status.warnings] } : {}),
      };

      if (shouldIncludeRelay(entry)) {
        relays.push(entry);
      }
    }
  }

  return { relays };
}
