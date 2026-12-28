import { expect, it } from 'vitest';
import { SPAWN_SESSION_ERROR_CODES } from '@halohive/protocol';
import { sourceContextLookupError } from './sourceContextErrorModel';

it.each(['source_lookup_pending', 'source_recipe_missing'] as const)('distinguishes %s without changing retry codes', (reason) => {
  expect(sourceContextLookupError(reason)).toMatchObject({
    type: 'error',
    errorCode: SPAWN_SESSION_ERROR_CODES.SESSION_WEBHOOK_TIMEOUT,
    errorMessage: expect.stringContaining(reason),
  });
});
