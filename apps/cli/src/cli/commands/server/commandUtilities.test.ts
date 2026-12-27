import { describe, expect, it } from 'vitest';

import { defaultWebappUrlFromServerUrl } from './commandUtilities';

describe('defaultWebappUrlFromServerUrl', () => {
  it('uses the server origin as the web app', () => {
    expect(defaultWebappUrlFromServerUrl('https://hive.example.com/')).toBe('https://hive.example.com');
  });
});
