import { beforeEach, describe, expect, it, vi } from 'vitest';

const post = vi.hoisted(() => vi.fn());
vi.mock('axios', () => ({ default: { post } }));
vi.mock('@/api/client/serverHttpBaseUrl', () => ({ resolveServerHttpBaseUrl: () => 'https://hive.test' }));

import { dispatchBuiltInHaloHiveTool } from './dispatchBuiltInHaloHiveTool';
import { reportBug } from './reportBug';

describe('report_bug', () => {
  beforeEach(() => vi.resetAllMocks());

  it('stores an open bug under the bug prefix', async () => {
    const { id } = await reportBug({ token: 't', bug: { title: ' Crash ', description: 'on send' }, origin: { directory: '/p' } });

    const [url, body, options] = post.mock.calls[0]!;
    expect(url).toBe('https://hive.test/v1/kv');
    expect(options.headers.Authorization).toBe('Bearer t');
    expect(body.mutations[0]).toMatchObject({ key: `bug/${id}`, version: -1 });
    expect(JSON.parse(Buffer.from(body.mutations[0].value, 'base64').toString())).toMatchObject({ title: 'Crash', description: 'on send', directory: '/p', done: false });
  });

  it('is dispatched with a title and refused without one', async () => {
    const report = vi.fn(async () => ({ id: 'x' }));
    const call = (args: unknown) => dispatchBuiltInHaloHiveTool({ toolName: 'report_bug', args, sessionId: 's', deps: { reportBug: report } as never });

    expect(await call({ title: 'Broken' })).toEqual({ ok: true, result: { id: 'x' } });
    expect((await call({ title: ' ' })).ok).toBe(false);
    expect(report).toHaveBeenCalledTimes(1);
  });
});
