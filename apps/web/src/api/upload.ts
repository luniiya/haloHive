import { retryTransient } from "./retryTransient";
import nacl from "tweetnacl";

import { chunkAad, concatBytes, UPLOAD_INIT_REQUEST, type UploadedFile } from "@/sessions/attachmentsModel";

type Rpc = (method: string, params: unknown) => Promise<unknown>;

export const toB64 = (bytes: Uint8Array) => {
    let s = "";
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(s);
};
export const fromB64 = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
const random = (n: number) => crypto.getRandomValues(new Uint8Array(n));

/** Fails with the daemon's message when a step answers `{success:false}`. */
function ok<T>(r: unknown, step: string): T {
    const v = r as { success?: unknown; error?: unknown } | null;
    if (!v || v.success !== true) throw new Error(typeof v?.error === "string" ? v.error : `Upload ${step} failed`);
    return v as T;
}

/**
 * Encrypts one chunk for the daemon: AES-GCM with a fresh key, and that key sealed to the
 * daemon's one-time public key with a NaCl box (envelope v0: ephemeral key, nonce, box).
 */
export async function sealChunk(bytes: Uint8Array, uploadId: string, index: number, recipient: Uint8Array) {
    const dataKey = random(32);
    const nonce = random(12);
    const key = await crypto.subtle.importKey("raw", dataKey as BufferSource, "AES-GCM", false, ["encrypt"]);
    const cipher = new Uint8Array(
        await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce as BufferSource, additionalData: chunkAad(uploadId, index) as BufferSource }, key, bytes as BufferSource),
    );
    const eph = nacl.box.keyPair();
    const boxNonce = random(nacl.box.nonceLength);
    const boxed = nacl.box(dataKey, boxNonce, recipient, eph.secretKey);
    return {
        payloadBase64: toB64(concatBytes(Uint8Array.of(0), nonce, cipher)),
        encryptedDataKeyEnvelopeBase64: toB64(concatBytes(Uint8Array.of(0), eph.publicKey, boxNonce, boxed)),
    };
}

/** Uploads one file into the session's folder on its machine and returns where it landed. */
export async function uploadSessionFile(rpc: Rpc, file: File, messageLocalId: string): Promise<UploadedFile> {
    const request = <T>(step: string, params: unknown) =>
        retryTransient(async () => ok<T>(await rpc(`daemon.bulkTransfer.upload.${step}`, params), step));
    const init = await request<{ uploadId: string; chunkSizeBytes: number; recipientPublicKeyBase64: string }>("init", {
        ...UPLOAD_INIT_REQUEST, messageLocalId, fileName: file.name, sizeBytes: file.size,
    });
    const { uploadId, chunkSizeBytes } = init;
    const recipient = fromB64(init.recipientPublicKeyBase64);
    try {
        if (!(chunkSizeBytes > 0)) throw new Error("Upload init returned no chunk size");
        for (let offset = 0, index = 0; offset < file.size; offset += chunkSizeBytes, index++) {
            const bytes = new Uint8Array(await file.slice(offset, offset + chunkSizeBytes).arrayBuffer());
            const sealed = await sealChunk(bytes, uploadId, index, recipient);
            // the daemon treats a repeated chunk index as already written, so a retry is safe
            await request("chunk", { uploadId, index, ...sealed });
        }
        const done = await request<{ path: string; sizeBytes: number; sha256: string }>("finalize", { uploadId });
        return { name: file.name, path: done.path, sizeBytes: done.sizeBytes, sha256: done.sha256, ...(file.type ? { mimeType: file.type } : {}) };
    } catch (e) {
        void rpc("daemon.bulkTransfer.upload.abort", { uploadId }).catch(() => undefined);
        throw e;
    }
}
