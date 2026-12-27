import { describe, expect, it } from 'vitest';

import { buildHaloHiveCliInstallCommand, HALOHIVE_CLI_COMMAND_NAME } from './halohiveCliInstallCommand';

describe('buildHaloHiveCliInstallCommand', () => {
    it('installs from the server the machine connects to', () => {
        expect(buildHaloHiveCliInstallCommand('http://192.0.2.22:3005')).toBe('curl -fsSL http://192.0.2.22:3005/install.sh | sh');
        expect(buildHaloHiveCliInstallCommand(' https://hive.example.com/ ')).toBe('curl -fsSL https://hive.example.com/install.sh | sh');
    });

    it('names the command hh', () => {
        expect(HALOHIVE_CLI_COMMAND_NAME).toBe('hh');
    });
});
