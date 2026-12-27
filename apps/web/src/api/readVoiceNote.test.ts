import { expect, it, vi } from "vitest";
import { readVoiceNote } from "./readVoiceNote";
import { fromB64, sealChunk } from "./upload";

it("plays long WAVs through the machine's encrypted download API", async () => {
    let recipient: Uint8Array;
    const rpc = vi.fn()
        .mockRejectedValueOnce(new Error("File is too large to read"))
        .mockImplementationOnce(async (_, params) => {
            recipient = fromB64(params.recipientPublicKeyBase64);
            return { downloadId: "note", sizeBytes: 3 };
        })
        .mockImplementationOnce(async () => ({ ...await sealChunk(Uint8Array.of(65, 66), "note", 0, recipient), isLast: false }))
        .mockImplementationOnce(async () => ({ ...await sealChunk(Uint8Array.of(67), "note", 1, recipient), isLast: true }))
        .mockResolvedValueOnce({ success: true });
    await expect(readVoiceNote(rpc, "note.wav")).resolves.toBe("QUJD");
    expect(rpc).toHaveBeenLastCalledWith("daemon.bulkTransfer.download.finalize", { downloadId: "note" });
});

it("aborts oversized downloads before requesting any chunks", async () => {
    const rpc = vi.fn().mockRejectedValueOnce(new Error("File is too large to read"))
        .mockResolvedValueOnce({ downloadId: "note", sizeBytes: 30_000_000 })
        .mockResolvedValueOnce({ success: true });
    await expect(readVoiceNote(rpc, "note.wav")).rejects.toThrow("Invalid voice note size");
    expect(rpc).toHaveBeenNthCalledWith(3, "daemon.bulkTransfer.download.abort", { downloadId: "note" });
});
