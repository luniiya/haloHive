import { describe, expect, it } from 'vitest';

import { createOpenCodeAttachArgs } from './createOpenCodeAttachArgs';

const target = { baseUrl: 'https://hive.example.com', sessionId: 'ses_example' };

describe('OpenCode Live CLI', () => {
  it('passes the server, canonical directory and provider session to attach', () => {
    expect(createOpenCodeAttachArgs({ ...target, directory: '/work/./my project/', dialect: 'v1' }))
      .toEqual(['attach', target.baseUrl, '--dir', '/work/my project', '--session', target.sessionId]);
  });

  it.each(['C:\\', '/', '\\\\host\\share\\'])('keeps %s absolute for the v2 positional directory', directory => {
    expect(createOpenCodeAttachArgs({ ...target, directory, dialect: 'v2' }))
      .toEqual(['--server', target.baseUrl, '--session', target.sessionId, directory]);
  });
});
