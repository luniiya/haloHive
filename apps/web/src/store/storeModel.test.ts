import type { ServerPending } from "@/api/sessions";
import { describe, expect, it } from "vitest";

import type { SessionRow, StoredMessage } from "@/api/sessions";
import { applyEphemeral, applyMachineEphemeral, applyUpdate, emptyTranscript, mergeServerPending, settlePending, type Data, type PendingSend } from "./storeModel";

const row = (id: string, over: Partial<SessionRow> = {}): SessionRow => ({
    id,
    seq: 1,
    createdAt: 0,
    updatedAt: 0,
    active: false,
    activeAt: 0,
    archivedAt: null,
    metadata: null,
    metadataVersion: 1,
    agentState: null,
    agentStateVersion: 0,
    ...over,
});
const msg = (seq: number, localId: string | null = null): StoredMessage => ({
    id: `m${seq}`,
    seq,
    content: {},
    localId,
    createdAt: seq,
    updatedAt: seq,
});
const data = (over: Partial<Data> = {}): Data => ({ sessions: {}, transcripts: {}, ...over });

describe("applyUpdate", () => {
    it("adds a new session without its key", () => {
        const out = applyUpdate(data(), { t: "new-session", id: "a", sid: "a", seq: 2, metadata: "{}", dataEncryptionKey: null, active: true });
        expect(out.sessions.a).toMatchObject({ id: "a", seq: 2, active: true, archivedAt: null });
        expect(out.sessions.a).not.toHaveProperty("dataEncryptionKey");
    });

    it("patches known sessions and asks to fetch unknown ones", () => {
        const start = data({ sessions: { a: row("a") } });
        expect(applyUpdate(start, { t: "update-session", id: "a", active: true }).sessions.a?.active).toBe(true);
        const miss = applyUpdate(start, { t: "update-session", id: "zz", active: true });
        expect(miss.fetchSessions).toEqual(["zz"]);
        expect(miss.sessions).toBe(start.sessions);
    });

    it("deletes a session and its transcript", () => {
        const out = applyUpdate(data({ sessions: { a: row("a") }, transcripts: { a: emptyTranscript() } }), { t: "delete-session", sid: "a" });
        expect(out.sessions).toEqual({});
        expect(out.transcripts).toEqual({});
    });

    it("merges messages into a loaded transcript and settles the matching pending send", () => {
        const tr = { ...emptyTranscript(), loaded: true, messages: [msg(1)], pending: [{ localId: "L", text: "hi", createdAt: 0, failed: false }] };
        const out = applyUpdate(data({ sessions: { a: row("a") }, transcripts: { a: tr } }), { t: "new-message", sid: "a", message: msg(2, "L") });
        expect(out.transcripts.a?.messages.map((m) => m.seq)).toEqual([1, 2]);
        expect(out.transcripts.a?.pending).toEqual([]);
        expect(out.sessions.a?.seq).toBe(2);
    });

    it("leaves transcripts that were never loaded alone", () => {
        const start = data({ sessions: { a: row("a") } });
        expect(applyUpdate(start, { t: "new-message", sid: "a", message: msg(5) }).transcripts).toEqual({});
    });
});

describe("applyEphemeral", () => {
    it("sets activity and keeps identity when nothing changes", () => {
        const sessions = { a: row("a") };
        const next = applyEphemeral(sessions, { type: "activity", id: "a", active: true, activeAt: 5, thinking: true });
        expect(next.a).toMatchObject({ active: true, activeAt: 5, thinking: true });
        expect(applyEphemeral(next, { type: "activity", id: "a", active: true, activeAt: 5, thinking: true })).toBe(next);
        expect(applyEphemeral(sessions, { type: "machine-activity", id: "a" })).toBe(sessions);
    });
});

describe("applyMachineEphemeral", () => {
    const row = { id: "m", metadata: null, metadataVersion: 1, daemonState: null, active: false, activeAt: 5, revokedAt: null, replacedByMachineId: null };
    it("marks a machine online or offline", () => {
        const on = applyMachineEphemeral([row], { type: "machine-activity", id: "m", active: true, activeAt: 9 });
        expect(on?.[0]).toMatchObject({ active: true, activeAt: 9 });
        const off = applyMachineEphemeral(on, { type: "machine-status", machineId: "m", online: false, timestamp: 12 });
        expect(off?.[0]).toMatchObject({ active: false, activeAt: 12 });
    });
    it("leaves the list alone for other events and unknown machines", () => {
        const list = [row];
        expect(applyMachineEphemeral(list, { type: "activity", id: "m", active: true })).toBe(list);
        expect(applyMachineEphemeral(list, { type: "machine-activity", id: "x", active: true, activeAt: 1 })).toBe(list);
        expect(applyMachineEphemeral(null, { type: "machine-activity", id: "m", active: true, activeAt: 1 })).toBeNull();
    });
});

describe("settlePending", () => {
    const waiting = (localId: string): PendingSend => ({ localId, text: "hi", createdAt: 0, failed: false });
    const failure = { ...msg(9), content: { t: "plain", v: { role: "agent", content: { type: "acp", data: { type: "turn_failed" } } } } };

    it("drops the entry its echo settles", () => {
        expect(settlePending([waiting("a"), waiting("b")], msg(3, "a")).map((p) => p.localId)).toEqual(["b"]);
    });

    it("marks waiting messages not delivered when the turn fails", () => {
        expect(settlePending([waiting("a")], failure)).toEqual([{ ...waiting("a"), failed: true, notDelivered: true }]);
        const other = [waiting("a")];
        expect(settlePending(other, msg(4))).toBe(other);
    });
});

describe("mergeServerPending", () => {
    const row = (localId: string, text: string, createdAt: number, extra: Partial<ServerPending> = {}): ServerPending => ({
        localId,
        content: { t: "plain", v: { role: "user", content: { type: "text", text } } },
        status: "queued",
        createdAt,
        ...extra,
    });

    it("shows queued messages from the server after a reload, oldest first", () => {
        const out = mergeServerPending([], [row("b", "second", 20), row("a", "first", 10)]);
        expect(out.map((p) => [p.localId, p.text, p.failed])).toEqual([["a", "first", false], ["b", "second", false]]);
    });

    it("marks blocked rows not delivered, also when we already hold the bubble", () => {
        const local: PendingSend[] = [{ localId: "a", text: "hi", createdAt: 1, failed: false }];
        const out = mergeServerPending(local, [row("a", "hi", 1, { deliveryState: "blocked" }), row("b", "yo", 2, { deliveryState: "blocked" })]);
        expect(out.map((p) => [p.localId, p.failed, p.notDelivered])).toEqual([["a", true, true], ["b", true, true]]);
    });

    it("skips discarded rows, non-user rows and rows already in the transcript", () => {
        const delivered = { ...msg(5, "c") };
        const out = mergeServerPending(
            [],
            [row("a", "x", 1, { status: "discarded" }), { ...row("b", "x", 2), content: { v: { role: "agent" } } }, row("c", "x", 3)],
            [delivered],
        );
        expect(out).toEqual([]);
    });
});

it("keeps the original wire payload and file chips for blocked messages restored from the queue", () => {
    const file = { name: "pic.jpg", sizeBytes: 4, path: ".halohive/uploads/pic.jpg" };
    const meta = { displayText: "", halohive: { kind: "attachments.v1", payload: { attachments: [file] } } };
    const content = { v: { role: "user", content: { text: "attachment block" }, meta } };
    const [pending] = mergeServerPending([], [{ localId: "queued", createdAt: 1, content, status: "queued", deliveryState: "blocked" }]);
    expect(pending).toMatchObject({
        failed: true, text: "", files: [{ name: file.name, sizeBytes: 4 }],
        progress: { payload: { text: "attachment block", meta } },
    });
});
