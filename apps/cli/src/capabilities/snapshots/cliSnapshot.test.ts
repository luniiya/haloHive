import { afterEach, expect, it, vi } from 'vitest';
import { detectCliSnapshotOnDaemonPath, invalidateCliSnapshots } from './cliSnapshot';

vi.mock('@/runtime/managedTools/providerCliResolution', () => ({
    resolveProviderCliCommand(name: string) {
        if (name === 'qwen') throw new Error('provider unavailable');
        return { command: '/bin/claude', source: 'system' };
    },
}));
vi.mock('@halohive/cli-common/providers', async (importOriginal) => ({
    ...await importOriginal<typeof import('@halohive/cli-common/providers')>(),
    isProviderCliPathRunnable: () => true,
    classifyProviderCliInstall: () => null,
}));
vi.mock('./cliVersionCache', () => ({
    CliVersionCache: class {
        async read() { return '1.0'; }
        clear() {}
    },
}));

afterEach(() => {
    vi.unstubAllEnvs();
    invalidateCliSnapshots();
});

it('keeps installed agents available when a sibling probe rejects', async () => {
    vi.stubEnv('PATH', '');
    const snapshot = await detectCliSnapshotOnDaemonPath({ requestedCliNames: ['qwen', 'claude'] });
    expect(snapshot.clis.qwen.available).toBe(false);
    expect(snapshot.clis.claude.available).toBe(true);
});
