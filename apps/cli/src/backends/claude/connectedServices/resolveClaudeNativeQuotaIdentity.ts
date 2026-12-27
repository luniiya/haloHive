import { join } from 'node:path';

import { resolveHomeDirFromEnvironment } from '@halohive/cli-common/providers';

import { buildNativeProviderAccountUsageSourceProfileId } from '@/daemon/connectedServices/accountUsage/nativeSourceIdentity';

import { resolveClaudeConfigDirOverride } from '../utils/resolveClaudeConfigDirOverride';
import { resolveConfiguredClaudeConfigDir } from '../utils/resolveConfiguredClaudeConfigDir';
import { readClaudeOauthAccountIdentity, readClaudeRootConfigFile } from './claudeRootConfig';

export type ClaudeNativeQuotaIdentity = Readonly<{
  profileId: string;
  activeAccountId: string | null;
  providerOrganizationId: string | null;
  accountLabel: string | null;
}>;

/**
 * Where Claude Code keeps its account file for a native (non-pool) session: inside the config dir when
 * one is set, otherwise `~/.claude.json` next to (not inside) `~/.claude`.
 */
export function resolveClaudeNativeRootConfigPath(env: NodeJS.ProcessEnv): string {
  const override = resolveClaudeConfigDirOverride(env);
  return override ? join(override, '.claude.json') : join(resolveHomeDirFromEnvironment(env), '.claude.json');
}

/**
 * The usage identity of a native Claude session. A logged-in subscription is keyed on its Anthropic
 * account + organization, so the same subscription used from two machines or config dirs is one record
 * (labelled with its email). Without an account (api key, logged out) it falls back to the config dir.
 */
export async function resolveClaudeNativeQuotaIdentity(env: NodeJS.ProcessEnv): Promise<ClaudeNativeQuotaIdentity> {
  const root = await readClaudeRootConfigFile(resolveClaudeNativeRootConfigPath(env)).catch(() => null);
  const identity = readClaudeOauthAccountIdentity(root?.oauthAccount);
  if (identity.accountId && identity.providerOrganizationId) {
    return {
      profileId: buildNativeProviderAccountUsageSourceProfileId({
        kind: 'providerSubject',
        providerId: 'claude',
        material: `${identity.accountId}:${identity.providerOrganizationId}`,
      }),
      activeAccountId: identity.accountId,
      providerOrganizationId: identity.providerOrganizationId,
      accountLabel: identity.email,
    };
  }
  return {
    profileId: buildNativeProviderAccountUsageSourceProfileId({
      kind: 'localCredential',
      providerId: 'claude',
      material: resolveConfiguredClaudeConfigDir({ env }),
    }),
    activeAccountId: null,
    providerOrganizationId: null,
    accountLabel: null,
  };
}
