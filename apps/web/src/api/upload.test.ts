import nacl from "tweetnacl";
import { describe, expect, it, vi } from "vitest";

import { chunkAad } from "@/sessions/attachmentsModel";
import { isTransient, retryTransient } from "./retryTransient";
import { sealChunk, uploadSessionFile } from "./upload";

const b64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

describe("sealChunk", () => {
    it("produces what the daemon opens: v0 key envelope (eph key, nonce, box) and v0 AES-GCM chunk", async () => {
        const recipient = nacl.box.keyPair();
        const payload = new TextEncoder().encode("hello file");
        const sealed = await sealChunk(payload, "up1", 2, recipient.publicKey);

        const env = b64(sealed.encryptedDataKeyEnvelopeBase64);
        expect(env[0]).toBe(0);
        const dataKey = nacl.box.open(env.slice(57), env.slice(33, 57), env.slice(1, 33), recipient.secretKey);
        expect(dataKey?.length).toBe(32);

        const chunk = b64(sealed.payloadBase64);
        expect(chunk[0]).toBe(0);
        const key = await crypto.subtle.importKey("raw", dataKey as BufferSource, "AES-GCM", false, ["decrypt"]);
        const plain = await crypto.subtle.decrypt(
            { name: "AES-GCM", iv: chunk.slice(1, 13), additionalData: chunkAad("up1", 2) as BufferSource },
            key,
            chunk.slice(13),
        );
        expect(new TextDecoder().decode(plain)).toBe("hello file");
    });
});

describe("retryTransient", () => {
    it("recognizes a dropped socket but not a daemon refusal", () => {
        expect(isTransient(new Error("socket has been disconnected"))).toBe(true);
        expect(isTransient({ code: "offline", message: "offline" })).toBe(true);
        expect(isTransient(new Error("Unexpected chunk index"))).toBe(false);
    });

    it("retries a dropped call until it works", async () => {
        let n = 0;
        const result = await retryTransient(async () => {
            if (++n < 3) throw new Error("socket has been disconnected");
            return "done";
        }, [0, 0]);
        expect(result).toBe("done");
        expect(n).toBe(3);
    });

    it("gives up on a real error at once, and after the attempts on a drop", async () => {
        let n = 0;
        await expect(retryTransient(async () => { n++; throw new Error("Unexpected chunk index"); }, [0, 0])).rejects.toThrow("Unexpected");
        expect(n).toBe(1);
        n = 0;
        await expect(retryTransient(async () => { n++; throw new Error("socket has been disconnected"); }, [0, 0])).rejects.toThrow("disconnected");
        expect(n).toBe(3);
    });
});

it("retries init and finalize with unchanged IDs after transport errors", async () => {
    vi.useFakeTimers();
    try {
        const rpc = vi.fn()
            .mockRejectedValueOnce(new TypeError("Failed to fetch"))
            .mockResolvedValueOnce({ success: true, uploadId: "up", chunkSizeBytes: 100, recipientPublicKeyBase64: "" })
            .mockRejectedValueOnce(new DOMException("aborted", "AbortError"))
            .mockResolvedValueOnce({ success: true, path: "saved", sizeBytes: 0 });
        const uploading = uploadSessionFile(rpc, new File([], "empty"), "msg");
        await vi.advanceTimersByTimeAsync(1200);
        expect(await uploading).toMatchObject({ name: "empty", path: "saved" });
        expect(rpc.mock.calls[0]).toEqual(rpc.mock.calls[1]);
        expect(rpc.mock.calls[2]).toEqual(rpc.mock.calls[3]);
        expect(rpc).toHaveBeenCalledTimes(4);
    } finally {
        vi.useRealTimers();
    }
});

it("limits HTTP retries to temporary failures", () => {
    for (const status of [408, 502, 503, 504]) expect(isTransient({ status })).toBe(true);
    for (const status of [400, 401, 403, 413]) expect(isTransient({ status })).toBe(false);
});

it.each(["webm", "mp4"])("uploads a %s clip through encrypted chunks and preserves its MIME", async ext => {
    const name = "clip." + ext;
    const type = "video/" + ext;
    const key = nacl.box.keyPair().publicKey;
    const rpc = vi.fn()
        .mockResolvedValueOnce({ success: true, uploadId: "up", chunkSizeBytes: 2, recipientPublicKeyBase64: btoa(String.fromCharCode(...key)) })
        .mockResolvedValueOnce({ success: true })
        .mockResolvedValueOnce({ success: true })
        .mockResolvedValueOnce({ success: true, path: "saved", sizeBytes: 3 });
    expect(await uploadSessionFile(rpc, new File(["abc"], name, { type }), "msg")).toMatchObject({ name, mimeType: type, sizeBytes: 3 });
    expect(rpc.mock.calls.map(([method]) => method.split(".").pop())).toEqual(["init", "chunk", "chunk", "finalize"]);
});
