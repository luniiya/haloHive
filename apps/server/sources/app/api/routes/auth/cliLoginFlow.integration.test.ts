/**
 * First setup + CLI sign-in, end to end in one process: the real auth routes on a fresh SQLite DB,
 * driven by the real `hh auth login` code. No port, no running server: the CLI's fetch goes
 * straight into `app.inject`.
 */
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import Fastify from 'fastify';
import { serializerCompiler, validatorCompiler } from 'fastify-type-provider-zod';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createLightSqliteHarness, type LightSqliteHarness } from '@/testkit/lightSqliteHarness';
import { enableAuthentication } from '@/app/api/utils/enableAuthentication';
import { authRoutes } from './authRoutes';

const SERVER_URL = 'http://hive.test';
const OWNER = { username: 'owner', password: 'correct horse battery staple' };

let harness: LightSqliteHarness;
let app: any;
let cliHome: string;

/** A `fetch` for the CLI that answers from the in-process server. */
function createInjectFetch(): typeof fetch {
  return (async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
    expect(url.origin).toBe(SERVER_URL);
    const response = await app.inject({
      method: (init?.method ?? 'GET') as any,
      url: `${url.pathname}${url.search}`,
      headers: Object.fromEntries(new Headers(init?.headers).entries()),
      payload: typeof init?.body === 'string' ? init.body : undefined,
    });
    return new Response(response.statusCode === 204 ? null : response.body, {
      status: response.statusCode,
      headers: { 'content-type': String(response.headers['content-type'] ?? 'application/json') },
    });
  }) as typeof fetch;
}

async function api(method: 'GET' | 'POST', url: string, opts: { token?: string; body?: unknown } = {}) {
  const res = await app.inject({
    method,
    url,
    headers: opts.token ? { authorization: `Bearer ${opts.token}` } : {},
    payload: opts.body as any,
  });
  return { status: res.statusCode, body: res.body ? JSON.parse(res.body) : null };
}

async function loadCli() {
  const cliLogin = await import('../../../../../../cli/src/auth/cliLogin');
  const persistence = await import('../../../../../../cli/src/persistence');
  return { ...cliLogin, readCredentials: persistence.readCredentials };
}

beforeAll(async () => {
  harness = await createLightSqliteHarness({ tempDirPrefix: 'hh-cli-login-', initAuth: true });
  cliHome = await mkdtemp(join(tmpdir(), 'hh-cli-home-'));
  // The CLI reads its home and relay from env when its configuration module loads.
  process.env.HALOHIVE_HOME_DIR = cliHome;
  process.env.HALOHIVE_SERVER_URL = SERVER_URL;
  process.env.HALOHIVE_NO_BROWSER_OPEN = '1';

  app = Fastify();
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  enableAuthentication(app);
  authRoutes(app);
  await app.ready();
});

afterAll(async () => {
  await app?.close();
  await harness?.close();
  if (cliHome) await rm(cliHome, { recursive: true, force: true });
});

describe('first setup, then hh auth login', () => {
  let ownerWebToken: string;

  it('a fresh server asks for setup, and the CLI cannot sign in before it', async () => {
    expect((await api('GET', '/v1/auth/setup-status')).body).toMatchObject({ needsSetup: true });

    const { runPasswordLogin } = await loadCli();
    await expect(runPasswordLogin({
      serverUrl: SERVER_URL,
      username: OWNER.username,
      passwordFromStdin: true,
      readStdinPassword: async () => OWNER.password,
      fetchImpl: createInjectFetch(),
    })).rejects.toMatchObject({ code: 'setup-required' });
  });

  it('the web UI creates the admin account', async () => {
    const setup = await api('POST', '/v1/auth/setup', { body: OWNER });
    expect(setup.status).toBe(201);
    expect(setup.body.account).toMatchObject({ username: OWNER.username, isAdmin: true });
    ownerWebToken = setup.body.token;
    expect((await api('GET', '/v1/auth/setup-status')).body).toMatchObject({ needsSetup: false });
  });

  it('hh auth login (device code): approved in the web UI, CLI stores working credentials', async () => {
    const { runDeviceLogin, readCredentials } = await loadCli();
    const injectFetch = createInjectFetch();
    let approvedCode: string | null = null;

    // Stand in for the person who opens the link and presses Approve in the web UI.
    const fetchWithApproval = (async (input: any, init?: RequestInit) => {
      const response = await injectFetch(input, init);
      if (String(input).endsWith('/v1/auth/device') && init?.method === 'POST') {
        const started = await response.clone().json();
        approvedCode = started.userCode;
        const approval = await api('POST', '/v1/auth/device/approve', {
          token: ownerWebToken,
          body: { userCode: started.userCode },
        });
        expect(approval.status).toBe(200);
      }
      return response;
    }) as typeof fetch;

    const credentials = await runDeviceLogin({ serverUrl: SERVER_URL, noOpen: true, fetchImpl: fetchWithApproval });
    expect(approvedCode).toBeTruthy();
    expect(credentials?.token).toBeTruthy();

    const stored = await readCredentials();
    expect(stored?.token).toBe(credentials?.token);
    expect((await api('GET', '/v1/auth/ping', { token: stored!.token })).status).toBe(200);
    expect((await api('GET', '/v1/auth/me', { token: stored!.token })).body).toMatchObject({ username: OWNER.username });
  });

  it('hh auth login --password: wrong password is refused, right one signs in', async () => {
    const { runPasswordLogin, readCredentials } = await loadCli();
    const login = (password: string) => runPasswordLogin({
      serverUrl: SERVER_URL,
      username: OWNER.username,
      passwordFromStdin: true,
      readStdinPassword: async () => password,
      fetchImpl: createInjectFetch(),
    });

    await expect(login('nope')).rejects.toMatchObject({ code: 'invalid-credentials' });

    const credentials = await login(OWNER.password);
    expect((await readCredentials())?.token).toBe(credentials.token);
    expect((await api('GET', '/v1/auth/ping', { token: credentials.token })).status).toBe(200);
  });
});
