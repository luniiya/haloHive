/**
 * Platform adapter: UUID v4.
 *
 * Strategy:
 * - App runtime (native + web): use `expo-crypto` (Expo provides a web implementation internally).
 * - Web on an insecure origin (plain http on a LAN IP): `crypto.randomUUID` does not exist there,
 *   but `crypto.getRandomValues` does, so build the UUID from random bytes.
 * - Tests (vitest/node): alias `@/platform/randomUUID` to `randomUUID.node.ts`.
 */

import { randomUUID as expoRandomUUID } from 'expo-crypto';
import { Platform } from 'react-native';

import { uuidV4FromBytes } from './uuidV4';

export function randomUUID(): string {
    const cryptoObj = (globalThis as { crypto?: Crypto }).crypto;
    if (Platform.OS === 'web' && typeof cryptoObj?.randomUUID !== 'function' && cryptoObj?.getRandomValues) {
        return uuidV4FromBytes(cryptoObj.getRandomValues(new Uint8Array(16)));
    }
    return expoRandomUUID();
}
