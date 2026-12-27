import { Platform } from 'react-native';

import type { Encryption } from '@/sync/encryption/encryption';
import type { Profile } from '@/sync/domains/profiles/profile';
import { profileParse } from '@/sync/domains/profiles/profile';
import {
    applySettings as applySettingsDelta,
    settingsParse,
    SUPPORTED_SCHEMA_VERSION,
    type Settings,
} from '@/sync/domains/settings/settings';
import {
    pickLocalOnlyAccountSettings,
    stripLocalOnlyAccountSettings,
} from '@/sync/domains/settings/localOnlyAccountSettings';
import type { AccountSettingsScope } from '@/sync/domains/settings/scope/accountSettingsScope';
import { TokenStorage, type AuthCredentials } from '@/auth/storage/tokenStorage';
import { HappyError } from '@/utils/errors/errors';
import { listServerProfiles } from '@/sync/domains/server/serverProfiles';
import { getActiveServerSnapshot } from '@/sync/domains/server/serverRuntime';
import { serverFetch } from '@/sync/http/client';
import { openAccountScopedBlobCiphertext } from '@halohive/protocol';
import { deriveSettingsSecretsKey, sealSecretsDeep } from '@/sync/encryption/secretSettings';

export async function handleUpdateAccountSocketUpdate(params: {
    accountUpdate: any;
    updateCreatedAt: number;
    currentProfile: Profile;
    encryption: Encryption;
    settingsScope?: AccountSettingsScope | null;
    applyProfile: (profile: Profile) => void;
    applySettings: (settings: any, version: number) => void;
    applySettingsForScope?: (scope: AccountSettingsScope, settings: any, version: number) => void;
    getLocalSettings?: () => unknown;
    getPendingSettings?: () => Partial<Settings>;
    log: { log: (message: string) => void };
}): Promise<void> {
    const {
        accountUpdate,
        updateCreatedAt,
        currentProfile,
        encryption,
        settingsScope,
        applyProfile,
        applySettings,
        applySettingsForScope,
        getLocalSettings,
        getPendingSettings,
        log,
    } = params;

    const applyMergedSettings = (settings: any, version: number): void => {
        if (settingsScope && applySettingsForScope) {
            applySettingsForScope(settingsScope, settings, version);
            return;
        }
        applySettings(settings, version);
    };

    // Build updated profile with new data
    const updatedProfile: Profile = {
        ...currentProfile,
        firstName: accountUpdate.firstName !== undefined ? accountUpdate.firstName : currentProfile.firstName,
        lastName: accountUpdate.lastName !== undefined ? accountUpdate.lastName : currentProfile.lastName,
        username: accountUpdate.username !== undefined ? accountUpdate.username : currentProfile.username,
        avatar: accountUpdate.avatar !== undefined ? accountUpdate.avatar : currentProfile.avatar,
        linkedProviders:
            accountUpdate.linkedProviders !== undefined ? accountUpdate.linkedProviders : currentProfile.linkedProviders,
        connectedServices:
            accountUpdate.connectedServices !== undefined
                ? accountUpdate.connectedServices
                : currentProfile.connectedServices,
        connectedServicesV2:
            accountUpdate.connectedServicesV2 !== undefined
                ? accountUpdate.connectedServicesV2
                : currentProfile.connectedServicesV2,
        timestamp: updateCreatedAt, // Update timestamp to latest
    };

    // Apply the updated profile to storage
    applyProfile(updatedProfile);

    // Handle settings updates (new for profile sync)
    if (accountUpdate.settingsV2?.content || accountUpdate.settingsV2?.content === null) {
        try {
            const version = Number(accountUpdate.settingsV2?.version ?? 0);
            const content = accountUpdate.settingsV2?.content;
            let decryptedSettings: unknown = null;

            if (!content) {
                decryptedSettings = null;
            } else if (content.t === 'plain') {
                decryptedSettings = content.v;
            } else if (content.t === 'encrypted') {
                const machineKey = encryption.getContentPrivateKey();
                const opened = openAccountScopedBlobCiphertext({
                    kind: 'account_settings',
                    material: { type: 'dataKey', machineKey },
                    ciphertext: content.c,
                });
                decryptedSettings = opened?.value ?? (await encryption.decryptRaw(content.c));
            }

            const parsedSettings = decryptedSettings ? settingsParse(decryptedSettings) : settingsParse({});
            const secretsKey = encryption.hasEncryptionMaterial()
                ? await deriveSettingsSecretsKey(encryption.getContentPrivateKey())
                : null;
            const sealedSettings = sealSecretsDeep(parsedSettings, secretsKey);

            const localSettings = settingsParse(getLocalSettings ? getLocalSettings() : {});
            const localOnlyAccountSettings = pickLocalOnlyAccountSettings(localSettings);
            const pendingServerSettings = stripLocalOnlyAccountSettings(getPendingSettings ? getPendingSettings() : {});
            const projectedServerSettings = Object.keys(pendingServerSettings).length > 0
                ? applySettingsDelta(sealedSettings, pendingServerSettings)
                : sealedSettings;
            const mergedSettings = {
                ...projectedServerSettings,
                ...localOnlyAccountSettings,
            };

            applyMergedSettings(mergedSettings, version);
            log.log(`📋 Settings synced from server (v2, version ${version})`);
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            log.log(`Failed to process settings v2 update: ${message}`);
        }
    } else if (accountUpdate.settings?.value) {
        try {
            const machineKey = encryption.getContentPrivateKey();
            const opened = openAccountScopedBlobCiphertext({
                kind: 'account_settings',
                material: { type: 'dataKey', machineKey },
                ciphertext: accountUpdate.settings.value,
            });
            const decryptedSettings = opened?.value ?? (await encryption.decryptRaw(accountUpdate.settings.value));
            const parsedSettings = settingsParse(decryptedSettings);

            // Version compatibility check
            const settingsSchemaVersion = parsedSettings.schemaVersion ?? 1;
            if (settingsSchemaVersion > SUPPORTED_SCHEMA_VERSION) {
                console.warn(
                    `⚠️ Received settings schema v${settingsSchemaVersion}, ` +
                        `we support v${SUPPORTED_SCHEMA_VERSION}. Update app for full functionality.`,
                );
            }

            const localSettings = settingsParse(getLocalSettings ? getLocalSettings() : {});
            const localOnlyAccountSettings = pickLocalOnlyAccountSettings(localSettings);
            const pendingServerSettings = stripLocalOnlyAccountSettings(getPendingSettings ? getPendingSettings() : {});
            const projectedServerSettings = Object.keys(pendingServerSettings).length > 0
                ? applySettingsDelta(parsedSettings, pendingServerSettings)
                : parsedSettings;
            const mergedSettings = {
                ...projectedServerSettings,
                ...localOnlyAccountSettings,
            };

            applyMergedSettings(mergedSettings, accountUpdate.settings.version);
            log.log(
                `📋 Settings synced from server (schema v${settingsSchemaVersion}, version ${accountUpdate.settings.version})`,
            );
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            log.log(`Failed to process settings update: ${message}`);
            // Don't crash on settings sync errors, just log
        }
    }
}

export async function fetchAndApplyProfile(params: {
    credentials: AuthCredentials;
    applyProfile: (profile: Profile) => void;
    shouldContinue?: () => boolean;
}): Promise<void> {
    const { credentials, applyProfile } = params;
    const shouldContinue = params.shouldContinue ?? (() => true);
    if (!shouldContinue()) return;

    const response = await serverFetch('/v1/account/profile', {
        headers: {
            'Authorization': `Bearer ${credentials.token}`,
            'Content-Type': 'application/json',
        },
    }, { includeAuth: false });
    if (!shouldContinue()) return;

    if (!response.ok) {
        if (response.status >= 400 && response.status < 500 && response.status !== 408 && response.status !== 429) {
            throw new HappyError(`Failed to fetch profile (${response.status})`, false);
        }
        throw new Error(`Failed to fetch profile: ${response.status}`);
    }

    const data = await response.json();
    const parsedProfile = profileParse(data);
    if (!shouldContinue()) return;

    // Apply profile to storage
    applyProfile(parsedProfile);
}
