import { SPAWN_SESSION_ERROR_CODES } from '@halohive/protocol';

// Older clients use the webhook timeout code to resume the same nonce.
export function sourceContextLookupError(reason: 'source_lookup_pending' | 'source_recipe_missing') {
  return {
    type: 'error' as const,
    errorCode: SPAWN_SESSION_ERROR_CODES.SESSION_WEBHOOK_TIMEOUT,
    errorMessage: reason === 'source_lookup_pending'
      ? 'source_lookup_pending: The earlier source-context session is not available yet.'
      : 'source_recipe_missing: The earlier session has no readable replay recipe.',
  };
}
