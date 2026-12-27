/**
 * Claude-related settings helpers.
 *
 * IMPORTANT:
 * Claude reads and merges its session settings internally. Model discovery separately reads the
 * user-scoped `apiKeyHelper` through the model probe target owner.
 *
 * For haloHive-owned behavior (like whether we append co-authored-by credits),
 * we rely solely on haloHive settings propagated into env vars.
 */

/**
 * Check if Co-Authored-By lines should be included in commit messages
 * based on haloHive settings (propagated via env).
 * 
 * @returns true if Co-Authored-By should be included, false otherwise
 */
export function shouldIncludeCoAuthoredBy(): boolean {
  const envRaw = typeof process.env.HALOHIVE_SCM_INCLUDE_CO_AUTHORED_BY === 'string'
    ? process.env.HALOHIVE_SCM_INCLUDE_CO_AUTHORED_BY.trim()
    : '';
  if (envRaw === '1') return true;
  if (envRaw === '0') return false;
  return false;
}
