import { execFile } from 'node:child_process';
import { homedir } from 'node:os';
import { promisify } from 'node:util';
import { ApiClient } from '@/api/api';
import { configuration } from '@/configuration';
import { readCredentials } from '@/persistence';
import { buildNativeProviderAccountUsageSourceProfileId } from '@/daemon/connectedServices/accountUsage/nativeSourceIdentity';
import { buildProviderAccountUsageSnapshotFromConnectedServiceQuotaObservation } from '@/daemon/connectedServices/accountUsage/fromConnectedServiceQuotaObservation';
import { nativeAgyQuota } from './quotaFetcher';

async function sync() {
  if (configuration.serverUrl !== process.argv[2]) throw new Error('Unexpected haloHive server');
  const credentials = await readCredentials();
  if (!credentials) throw new Error('Sign in with hh first');
  const { stdout } = await promisify(execFile)('agy', ['usage', '--json'], { timeout: 60000 });
  const profileId = buildNativeProviderAccountUsageSourceProfileId({
    kind: 'localCredential', providerId: 'antigravity', material: homedir(),
  });
  const snapshot = nativeAgyQuota(JSON.parse(stdout), profileId, Date.now());
  const usage = buildProviderAccountUsageSnapshotFromConnectedServiceQuotaObservation({ snapshot });
  const client = await ApiClient.create(credentials);
  await client.registerProviderAccountUsageSnapshotPlain({
    recordId: usage.recordId, content: { t: 'plain', v: usage },
    metadata: { fetchedAt: usage.fetchedAtMs, staleAfterMs: usage.staleAfterMs, status: 'ok' },
  });
  console.log('Published Antigravity meters', usage.meters.length);
}

sync().catch(error => {
  console.error('Antigravity sync failed', error.name, error.code);
  process.exitCode = 1;
});
