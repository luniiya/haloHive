import nacl from "tweetnacl";
import { chunkAad, MAX_ATTACHMENT_BYTES } from "@/sessions/attachmentsModel";
import { fromB64, toB64 } from "./upload";

type Rpc = <T>(method: string, params: unknown) => Promise<T>;
type Chunk = { payloadBase64: string; encryptedDataKeyEnvelopeBase64: string; isLast: boolean };

async function openChunk(chunk: Chunk, id: string, index: number, secret: Uint8Array) {
    const envelope = fromB64(chunk.encryptedDataKeyEnvelopeBase64);
    const payload = fromB64(chunk.payloadBase64);
    if (envelope[0] !== 0 || payload[0] !== 0) throw new Error("Unsupported transfer version");
    const raw = nacl.box.open(envelope.slice(57), envelope.slice(33, 57), envelope.slice(1, 33), secret);
    if (!raw) throw new Error("Invalid transfer key");
    const key = await crypto.subtle.importKey("raw", raw as BufferSource, "AES-GCM", false, ["decrypt"]);
    return new Uint8Array(await crypto.subtle.decrypt(
        { name: "AES-GCM", iv: payload.slice(1, 13), additionalData: chunkAad(id, index) as BufferSource },
        key, payload.slice(13),
    ));
}

/** Keep short recordings on readFile. Longer files exceed the daemon's inline read limit. */
export async function readRecording(rpc: Rpc, path: string): Promise<string> {
    try {
        return (await rpc<{ content: string }>("readFile", { path })).content;
    } catch (error) {
        if (!(error instanceof Error && error.message === "File is too large to read")) throw error;
    }

    const recipient = nacl.box.keyPair();
    const { downloadId, sizeBytes } = await rpc<{ downloadId: string; sizeBytes: number }>("daemon.bulkTransfer.download.init", {
        t: "session_file_download_v1", path, recipientPublicKeyBase64: toB64(recipient.publicKey),
    });
    try {
        if (!Number.isSafeInteger(sizeBytes) || sizeBytes <= 0 || sizeBytes > MAX_ATTACHMENT_BYTES) {
            throw new Error("Invalid recording size");
        }
        const bytes = new Uint8Array(sizeBytes);
        let offset = 0;
        for (let index = 0; offset < sizeBytes; index++) {
            const chunk = await rpc<Chunk>("daemon.bulkTransfer.download.chunk", { downloadId, index });
            const data = await openChunk(chunk, downloadId, index, recipient.secretKey);
            bytes.set(data, offset);
            offset += data.length;
            if (!data.length || chunk.isLast !== (offset === sizeBytes)) throw new Error("Invalid recording length");
        }
        await rpc("daemon.bulkTransfer.download.finalize", { downloadId });
        return toB64(bytes);
    } catch (error) {
        await rpc("daemon.bulkTransfer.download.abort", { downloadId }).catch(() => undefined);
        throw error;
    }
}
