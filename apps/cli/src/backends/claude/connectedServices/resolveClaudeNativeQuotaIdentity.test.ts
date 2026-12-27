import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { resolveClaudeNativeQuotaIdentity, resolveClaudeNativeRootConfigPath } from './resolveClaudeNativeQuotaIdentity';

const account = { accountUuid: 'acc-1', organizationUuid: 'org-1', emailAddress: 'me@example.com' };

describe('resolveClaudeNativeQuotaIdentity', () => {
    let home: string;
    beforeEach(async () => {
        home = await mkdtemp(join(tmpdir(), 'hh-claude-id-'));
    });
    afterEach(async () => {
        await rm(home, { recursive: true, force: true });
    });

    it('reads ~/.claude.json without a config dir, and <dir>/.claude.json with one', () => {
        expect(resolveClaudeNativeRootConfigPath({ HOME: home })).toBe(join(home, '.claude.json'));
        expect(resolveClaudeNativeRootConfigPath({ HOME: home, CLAUDE_CONFIG_DIR: join(home, 'alt') })).toBe(join(home, 'alt', '.claude.json'));
    });

    it('keys a logged-in subscription on its account, the same from any config dir', async () => {
        await writeFile(join(home, '.claude.json'), JSON.stringify({ oauthAccount: account }));
        await mkdir(join(home, 'alt'));
        await writeFile(join(home, 'alt', '.claude.json'), JSON.stringify({ oauthAccount: account }));

        const a = await resolveClaudeNativeQuotaIdentity({ HOME: home });
        const b = await resolveClaudeNativeQuotaIdentity({ HOME: home, CLAUDE_CONFIG_DIR: join(home, 'alt') });
        expect(a).toEqual(b);
        expect(a).toMatchObject({ activeAccountId: 'acc-1', providerOrganizationId: 'org-1', accountLabel: 'me@example.com' });
        expect(a.profileId).toMatch(/^acct:[a-f0-9]{48}$/);
    });

    it('tells two accounts apart', async () => {
        await writeFile(join(home, '.claude.json'), JSON.stringify({ oauthAccount: account }));
        await mkdir(join(home, 'alt'));
        await writeFile(join(home, 'alt', '.claude.json'), JSON.stringify({ oauthAccount: { ...account, accountUuid: 'acc-2' } }));

        const a = await resolveClaudeNativeQuotaIdentity({ HOME: home });
        const b = await resolveClaudeNativeQuotaIdentity({ HOME: home, CLAUDE_CONFIG_DIR: join(home, 'alt') });
        expect(a.profileId).not.toBe(b.profileId);
    });

    it('falls back to the config dir when no account is logged in', async () => {
        const id = await resolveClaudeNativeQuotaIdentity({ HOME: home });
        expect(id).toMatchObject({ activeAccountId: null, providerOrganizationId: null, accountLabel: null });
        expect(id.profileId).toMatch(/^native:[a-f0-9]{48}$/);
    });
});
