import { mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { afterAll, beforeEach, expect, it, vi } from 'vitest';

const home = await vi.hoisted(async () => {
  const { mkdtemp } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const directory = await mkdtemp(join(tmpdir(), 'opencode-daemon-attach-'));
  process.env.HALOHIVE_HOME_DIR = directory;
  return directory;
});

import type { Metadata } from '@/api/types';
import type { Credentials } from '@/persistence';
import type { RawSessionRecord } from '@/session/transport/http/sessionsHttp';
import { evaluateCliSessionAttachEligibility } from '@/session/attach/evaluateCliSessionAttachEligibility';
import { maybeUpdateOpenCodeSessionIdMetadata } from '../utils/opencodeSessionIdMetadata';
import { resolveOpenCodeProviderAttachTargetWithManagedServerFallback } from './evaluateOpenCodeProviderAttachEligibility';

const fingerprint = 'a'.repeat(64);
const servers = join(home, 'opencode', 'managed-servers', 'clients-tracked');
const credentials = { token: 'token', encryption: null } as unknown as Credentials;

beforeEach(async () => { await rm(servers, { recursive: true, force: true }); });
afterAll(async () => { await rm(home, { recursive: true, force: true }); });

const writeServerState = async () => {
  await mkdir(servers, { recursive: true });
  await writeFile(join(servers, `${fingerprint}.json`), JSON.stringify({
    v: 2, baseUrl: 'http://127.0.0.1:4096', pid: 1, startedAtMs: 1, status: 'ready', launchEnvFingerprint: fingerprint,
  }));
};

/** Metadata exactly as a daemon-started OpenCode runner publishes it. */
const publishMetadata = async () => {
  let metadata = { flavor: 'opencode', path: '/work', host: 'box', machineId: 'm1', startedBy: 'daemon' } as unknown as Metadata;
  await maybeUpdateOpenCodeSessionIdMetadata({
    getOpenCodeSessionId: () => 'ses_1',
    backendMode: 'server',
    managedServerLaunchFingerprint: fingerprint,
    updateHappySessionMetadata: update => { metadata = update(metadata); },
    lastPublished: { sessionId: null, backendMode: null, serverBaseUrl: null, serverBaseUrlExplicit: false },
  });
  return metadata;
};

const evaluate = (metadata: Metadata) => evaluateCliSessionAttachEligibility({
  credentials,
  rawSession: { id: 's1', active: true, encryptionMode: 'plain', metadata: JSON.stringify(metadata) } as unknown as RawSessionRecord,
  currentMachineId: 'm1', currentMachineHost: 'box', localAttachmentInfo: null, insideTmux: false,
});

it('attaches a daemon-started session to its managed server without a local terminal record', async () => {
  await writeServerState();
  const metadata = await publishMetadata();
  expect(await evaluate(metadata)).toMatchObject({ eligible: true, agentId: 'opencode', attachStrategy: 'provider_attach' });
  expect(await resolveOpenCodeProviderAttachTargetWithManagedServerFallback({ metadata })).toMatchObject({
    eligible: true, baseUrl: 'http://127.0.0.1:4096', vendorSessionId: 'ses_1', directory: '/work',
  });
});

it('refuses once the managed server is gone', async () => {
  expect(await evaluate(await publishMetadata())).toMatchObject({
    eligible: false, reason: expect.stringContaining('managed OpenCode server affinity is unavailable'),
  });
});
