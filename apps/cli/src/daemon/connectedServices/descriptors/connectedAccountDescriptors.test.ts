import { expect, it } from 'vitest';
import { resolveConnectedAccountOauthConfig } from './connectedAccountDescriptors';

it.each([['antigravity', 'AGY'], ['gemini', 'GEMINI']] as const)('reads %s credentials only from the environment', (id, provider) => {
  expect(resolveConnectedAccountOauthConfig(id, {}).clientSecret).toBeUndefined();
  expect(resolveConnectedAccountOauthConfig(id, {
    [`HALOHIVE_CONNECTED_SERVICES_${provider}_OAUTH_CLIENT_SECRET`]: ' fixture ',
  }).clientSecret).toBe('fixture');
});
