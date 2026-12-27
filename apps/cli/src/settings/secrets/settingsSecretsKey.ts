import {
  deriveSettingsSecretsKeySetV1,
  type AccountScopedCryptoMaterial,
} from '@halohive/protocol';

import { requireEncryptionCredentials, type Credentials } from '@/persistence';

function resolveSettingsSecretsMaterial(credentials: Credentials): AccountScopedCryptoMaterial {
  requireEncryptionCredentials(credentials);
  return credentials.encryption.type === 'legacy'
    ? { type: 'legacy', secret: credentials.encryption.secret }
    : { type: 'dataKey', machineKey: credentials.encryption.machineKey };
}

/**
 * Key that seals settings secrets client-side, or `null` for sign-ins without account key material
 * (password/device credentials v2, token-only). Those accounts are plain: secrets are kept as plain
 * values in the account settings, which the server seals at rest with its master secret.
 */
export function deriveSettingsSecretsKeyForCredentials(credentials: Credentials): Uint8Array | null {
  if (!credentials.encryption) return null;
  return deriveSettingsSecretsKeySetV1(resolveSettingsSecretsMaterial(credentials)).writeKey;
}

/**
 * Keys that can open settings secrets sealed with account key material. Sign-ins without key material
 * have none: plain secret values read as-is, and values sealed by an old key-based sign-in stay unreadable.
 */
export function deriveSettingsSecretsReadKeysForCredentials(credentials: Credentials): readonly Uint8Array[] {
  if (!credentials.encryption) return [];
  return deriveSettingsSecretsKeySetV1(resolveSettingsSecretsMaterial(credentials)).readKeys;
}
