import { beforeEach, describe, expect, it, vi } from "vitest";

import type { UpdateBody } from "@/api/socket";

const m = vi.hoisted(() => ({ onUpdate: (_: { body: UpdateBody }) => undefined as void, onStatus: (_: boolean) => undefined as void, messages: vi.fn() }));

vi.mock("@/api/http", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/api/http")>()), readToken: () => "tok", writeToken: () => undefined }));
vi.mock("@/api/auth", () => ({ authApi: { login: async () => ({ token: "tok", account: { id: "me" } }) } }));
vi.mock("@/api/organization", () => ({ organizationApi: { snapshot: async () => ({ snapshot: null }) } }));
vi.mock("@/api/sessions", () => ({ sessionsApi: { list: async () => ({ sessions: [], hasNext: false }), get: async () => Promise.reject(new Error("gone")), messages: m.messages, pending: async () => ({ pending: [] }) } }));
vi.mock("@/api/socket", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@/api/socket")>()),
    connectUpdates: (_: string, on: Pick<typeof m, "onUpdate" | "onStatus">) => {
        m.onUpdate = on.onUpdate;
        m.onStatus = on.onStatus;
        return { close: () => undefined };
    },
}));

import { authenticate, getState, openTranscript } from "./store";

const send = (seq: number, callId: string, sessionId: string) => ({
    id: `m${seq}`, seq, localId: null, createdAt: 0, updatedAt: 0,
    content: { t: "plain", v: { role: "agent", content: { type: "acp", data: { type: "tool-call", callId, name: "mcp__halohive__session_message_send", input: { sessionId, message: "hi" } } } } },
});

beforeEach(() => authenticate("login", "u", "p"));

describe("agents messaging each other", () => {
    it("flies for live messages but not for those caught up after a reconnect", async () => {
        m.messages.mockResolvedValueOnce({ messages: [send(1, "old", "s2")] });
        await openTranscript("s1");
        expect(getState().officeLive.flights).toEqual([]);

        m.onUpdate({ body: { t: "new-message", sid: "s1", message: send(2, "c2", "s2") } });
        expect(getState().officeLive.flights).toMatchObject([{ key: "c2", from: "s1", to: "s2", kind: "message" }]);
        expect(getState().toolPuffs.s1).toMatchObject([{ label: "MESSAGE" }]);

        m.onStatus(true);
        m.messages.mockResolvedValueOnce({ messages: [send(3, "c3", "s3")] });
        m.onStatus(true);
        await vi.waitFor(() => expect(getState().officeLive.activity.s1?.callId).toBe("c3"));
        expect(getState().officeLive.flights).toHaveLength(1);
    });
});
