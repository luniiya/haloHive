import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
    rpc: vi.fn(),
    upload: vi.fn(),
    list: vi.fn(),
    get: vi.fn(),
    sendText: vi.fn(),
}));

vi.mock("@/api/http", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@/api/http")>()),
    readToken: () => "tok",
    writeToken: () => undefined,
}));
vi.mock("@/api/upload", () => ({ uploadSessionFile: m.upload }));
vi.mock("@/api/auth", () => ({ authApi: { login: async () => ({ token: "tok", account: { id: "me" } }) } }));
vi.mock("@/api/organization", () => ({ organizationApi: { snapshot: async () => ({ snapshot: null }) } }));
vi.mock("@/api/sessions", () => ({ sessionsApi: { list: m.list, get: m.get, sendText: m.sendText } }));
vi.mock("@/api/socket", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@/api/socket")>()),
    connectUpdates: () => ({ close: () => undefined, rpc: m.rpc }),
}));

import { RpcCallError } from "@/api/socket";
import { authenticate, getState, retryMessage, sendMessage } from "./store";

const row = (active: boolean) => ({ id: "s1", active, metadata: null, seq: 0, updatedAt: 0 });
const flush = () => new Promise((r) => setTimeout(r, 0));

beforeEach(async () => {
    vi.resetAllMocks();
    m.list.mockResolvedValue({ sessions: [row(false)], hasNext: false });
    m.sendText.mockResolvedValue({});
    await authenticate("login", "u", "p");
});

describe("sendMessage with a stale 'stopped' row", () => {
    it("sends to the agent and skips the resume when the server says it is running", async () => {
        m.get.mockResolvedValue({ session: row(true) });
        m.rpc.mockResolvedValue({ ok: true });
        const resume = vi.fn(async () => undefined);
        await sendMessage("s1", "hi", resume);
        await flush();
        expect(resume).not.toHaveBeenCalled();
        expect(m.rpc).toHaveBeenCalledWith("s1", "session.userMessage.send", expect.objectContaining({ text: "hi" }), 20_000);
        expect(m.sendText).not.toHaveBeenCalled();
    });

    it("tries the agent even without a resume plan", async () => {
        m.rpc.mockResolvedValue({ ok: true });
        await sendMessage("s1", "hi");
        expect(m.rpc).toHaveBeenCalledTimes(1);
        expect(m.sendText).not.toHaveBeenCalled();
    });

    it("resumes, then commits to the transcript, when no agent is listening", async () => {
        m.get.mockResolvedValue({ session: row(false) });
        m.rpc.mockRejectedValue(new RpcCallError("RPC method not available", "RPC_METHOD_NOT_AVAILABLE"));
        const resume = vi.fn(async () => undefined);
        await sendMessage("s1", "hi", resume);
        expect(resume).toHaveBeenCalledTimes(1);
        expect(m.sendText).toHaveBeenCalledWith("s1", "hi", expect.any(String), expect.any(Object));
    });
});

describe("mobile delivery", () => {
    beforeEach(() => { vi.useFakeTimers(); });
    afterEach(() => { vi.useRealTimers(); });
    const files = [new File(["a"], "a.jpg"), new File(["b"], "b.pdf")];
    const uploaded = files.map(({ name, size }) => ({ name, path: ".halohive/uploads/" + name, sizeBytes: size }));
    const last = () => getState().transcripts.s1!.pending.at(-1)!;

    it("resumes a partial attachment-only send without uploading the first file again", async () => {
        m.upload.mockResolvedValueOnce(uploaded[0]).mockRejectedValueOnce(new TypeError("Failed to fetch")).mockResolvedValueOnce(uploaded[1]);
        await sendMessage("s1", "", undefined, files);
        const { localId } = last();
        expect(last().failed).toBe(true);
        expect(m.rpc).not.toHaveBeenCalled();
        await Promise.all([retryMessage("s1", localId), retryMessage("s1", localId)]);
        expect(m.upload.mock.calls.map(([, file]) => file)).toEqual([files[0], files[1], files[1]]);
        expect(m.rpc).toHaveBeenCalledTimes(1);
        expect(m.rpc.mock.calls[0]![2]).toMatchObject({
            localId, text: expect.stringMatching(/a\.jpg[\s\S]*b\.pdf/),
            meta: { displayText: "", halohive: { payload: { attachments: uploaded } } },
        });
        expect(last().failed).toBe(false);
    });

    it("keeps the HTTP payload and ID through backoff and manual retry", async () => {
        m.upload.mockResolvedValueOnce(uploaded[0]).mockResolvedValueOnce(uploaded[1]);
        m.rpc.mockRejectedValue(new RpcCallError("method not found"));
        m.sendText.mockRejectedValue(new TypeError("Failed to fetch"));
        const sending = sendMessage("s1", "look", undefined, files);
        await vi.advanceTimersByTimeAsync(599);
        expect(last()).toMatchObject({ sending: true, failed: false });
        expect(m.sendText).toHaveBeenCalledTimes(1);
        await vi.advanceTimersByTimeAsync(4501);
        await sending;
        expect(last().failed).toBe(true);
        m.sendText.mockResolvedValue({});
        await retryMessage("s1", last().localId);
        expect(m.upload).toHaveBeenCalledTimes(2);
        expect(m.sendText).toHaveBeenCalledTimes(5);
        for (const call of m.sendText.mock.calls) expect(call).toEqual(m.sendText.mock.calls[0]);
        expect(m.sendText.mock.calls[4]![3]).toMatchObject({ displayText: "look", halohive: { payload: { attachments: uploaded } } });
        expect(last().failed).toBe(false);
    });

    it("replays a timed out runner request with the same ID", async () => {
        m.rpc.mockRejectedValueOnce(new Error("operation has timed out")).mockResolvedValueOnce({});
        const sending = sendMessage("s1", "hello");
        await vi.advanceTimersByTimeAsync(600);
        await sending;
        expect(m.rpc.mock.calls[1]).toEqual(m.rpc.mock.calls[0]);
        expect(m.sendText).not.toHaveBeenCalled();
    });
});
