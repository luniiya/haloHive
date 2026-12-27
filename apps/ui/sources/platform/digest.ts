/**
 * Platform adapter: message digest.
 *
 * Strategy:
 * - App runtime (native + web): use `expo-crypto` (Expo provides a web implementation internally).
 * - Web on an insecure origin (plain http on a LAN IP): SubtleCrypto does not exist there, so hash
 *   with the pure-JS @noble/hashes implementation instead.
 * - Tests (vitest/node): alias `@/platform/digest` to `digest.node.ts`.
 */

import * as ExpoCrypto from 'expo-crypto';
import { sha256, sha512 } from '@noble/hashes/sha2';
import { Platform } from 'react-native';

export type DigestAlgorithm = 'SHA-256' | 'SHA-512';

function isWebRuntime(): boolean {
    return Platform.OS === 'web';
}

function hasWebCryptoSubtleDigest(): boolean {
    const cryptoObj = (globalThis as any).crypto as Crypto | undefined;
    return typeof cryptoObj?.subtle?.digest === 'function';
}

export async function digest(algorithm: DigestAlgorithm, data: Uint8Array): Promise<Uint8Array> {
    if (isWebRuntime() && !hasWebCryptoSubtleDigest()) {
        return algorithm === 'SHA-256' ? sha256(data) : sha512(data);
    }

    const expoAlgo =
        algorithm === 'SHA-256'
            ? ExpoCrypto.CryptoDigestAlgorithm.SHA256
            : ExpoCrypto.CryptoDigestAlgorithm.SHA512;
    // `expo-crypto` expects `BufferSource` (ArrayBuffer-backed views). Some TS libs model `Uint8Array`
    // as possibly backed by `SharedArrayBuffer`, so copy to a plain `ArrayBuffer`-backed view.
    const safeData = new Uint8Array(data);
    const out = await ExpoCrypto.digest(expoAlgo, safeData);
    return new Uint8Array(out);
}
