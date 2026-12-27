import { afterEach, describe, expect, it, vi } from 'vitest';

import { resolveRemoteAssetFileUrl, revalidateRemoteManifest } from './remoteManifest';

afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
});

describe('release notes remote source', () => {
    it('has no default remote source', () => {
        vi.stubEnv('EXPO_PUBLIC_HALOHIVE_RELEASE_NOTES_ASSETS_REPO', '');
        vi.stubEnv('EXPO_PUBLIC_HALOHIVE_RELEASE_NOTES_MANIFEST_URL', '');
        expect(resolveRemoteAssetFileUrl('release-notes__manifest.json')).toBe('');
    });

    it('does not fetch anything when unconfigured', async () => {
        vi.stubEnv('EXPO_PUBLIC_HALOHIVE_RELEASE_NOTES_ASSETS_REPO', '');
        vi.stubEnv('EXPO_PUBLIC_HALOHIVE_RELEASE_NOTES_MANIFEST_URL', '');
        const fetchMock = vi.fn();
        vi.stubGlobal('fetch', fetchMock);
        const result = await revalidateRemoteManifest();
        expect(fetchMock).not.toHaveBeenCalled();
        expect(result.manifest.committed).toBe(false);
    });

    it('uses a configured repo', () => {
        vi.stubEnv('EXPO_PUBLIC_HALOHIVE_RELEASE_NOTES_ASSETS_REPO', 'me/notes');
        expect(resolveRemoteAssetFileUrl('release-notes__assets-index.json')).toContain('github.com/me/notes/');
    });
});
