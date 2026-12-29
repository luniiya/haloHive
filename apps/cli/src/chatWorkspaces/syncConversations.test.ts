import axios from 'axios';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { configuration } from '@/configuration';
import { runChat } from './chatCommand';
import { chatDataRoot } from './chatWorkspaceModel';

vi.mock('@/api/session/resolveSessionCreateEncryptionMode', () => ({
  resolveSessionCreateEncryptionMode: async () => ({ desiredSessionEncryptionMode: 'plain', serverSupportsFeatureSnapshot: true }),
}));

let home: string;
const server = 'https://hive.example.com';
beforeEach(async () => {
  home = await fs.mkdtemp(path.join(os.tmpdir(), 'chat-import-'));
  vi.spyOn(os, 'homedir').mockReturnValue(home);
  const credentials = path.join(home, 'servers', 'study', 'access.key');
  await fs.mkdir(path.dirname(credentials), { recursive: true });
  await fs.writeFile(credentials, JSON.stringify({ token: 'fixture', accountId: 'account', username: 'user' }));
  vi.spyOn(configuration, 'privateKeyFile', 'get').mockReturnValue(credentials);
  vi.spyOn(configuration, 'activeServerId', 'get').mockReturnValue('study');
  vi.spyOn(configuration, 'apiServerUrl', 'get').mockReturnValue(server);
});
afterEach(async () => {
  vi.restoreAllMocks();
  await fs.rm(home, { recursive: true, force: true });
});

it('imports templates with the active profile token and a relay-sized timeout', async () => {
  await fs.mkdir(path.join(home, '.config', 'lmchatty', 'templates', 'Study'), { recursive: true });
  const workspace = { slug: 'study', name: 'Study', createdAt: 1, updatedAt: 1, revision: 'r', fileCount: 0, bytes: 0 };
  const get = vi.spyOn(axios, 'get').mockResolvedValue({ status: 200, data: { workspace, files: [] } });
  const print = vi.spyOn(console, 'log').mockImplementation(() => {});
  await runChat(['import', 'templates']);
  expect(get).toHaveBeenCalledWith(server + '/v1/chat-workspaces/study/files', expect.objectContaining({
    headers: expect.objectContaining({ Authorization: 'Bearer fixture' }), timeout: 15_000,
  }));
  expect(print).toHaveBeenCalledWith(JSON.stringify([{ slug: 'study', outcome: 'synced' }]));
});

it('replays dated links by stable ID with plain token-only credentials and server pins', async () => {
  const dir = path.join(chatDataRoot(home), 'abcd1234');
  await fs.mkdir(path.join(dir, 'Original'), { recursive: true });
  const file = path.join(dir, '.lmchatty-meta');
  await fs.mkdir(path.join(chatDataRoot(home), 'chat-web'));
  const fields = 'workspace=teacher\ndirectory=Original\ncreated=1700000000\nengine=codex\npinned=true\n';
  await fs.writeFile(file, fields + 'title=Lesson');
  const tags = new Set<string>();
  const post = vi.spyOn(axios, 'post').mockImplementation(async (_, body) => {
    const { tag, metadata } = body as { tag: string; metadata: string };
    const resolution = tags.has(tag) ? 'existing' : 'created';
    tags.add(tag);
    return { status: 200, data: { resolution, session: {
      id: 's1', seq: 0, createdAt: 1, updatedAt: 1, active: false, activeAt: 1, metadata, metadataVersion: 1,
      agentState: null, agentStateVersion: 0, dataEncryptionKey: null, encryptionMode: 'plain',
    } } };
  });
  const put = vi.spyOn(axios, 'put').mockResolvedValue({ status: 200 });
  await runChat(['import', 'conversations']);
  await fs.writeFile(file, fields + 'title=Renamed');
  await runChat(['import', 'conversations']);
  expect(post).toHaveBeenCalledTimes(2);
  expect(tags.size).toBe(1);
  expect(post.mock.calls[0]![1]).toMatchObject({
    tag: expect.stringMatching(/^direct:v1:[a-f0-9]{64}$/), sourceCreatedAtMs: 1700000000000, sourceUpdatedAtMs: 1700000000000,
  });
  expect(JSON.parse((post.mock.calls[0]![1] as { metadata: string }).metadata)).toMatchObject({
    name: 'Lesson', chatWorkspace: 'teacher', pinned: true, flavor: 'codex', path: path.join(dir, 'Original'),
  });
  expect(put).toHaveBeenCalledWith(server + '/v2/session-organization/pins/s1', { pinned: true }, expect.anything());
});
