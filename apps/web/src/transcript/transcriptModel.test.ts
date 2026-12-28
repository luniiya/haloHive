import { describe, expect, it } from "vitest";

import { buildTranscript, isTurnFailure, mergeMessages, toolResultText, turnFailure, type RawMessage } from "./transcriptModel";

let seq = 0;
const plain = (role: "user" | "agent", content: unknown): RawMessage => {
    seq += 1;
    return { id: `m${seq}`, seq, content: { t: "plain", v: { role, content } } };
};
const user = (text: string) => plain("user", { type: "text", text });
const acp = (data: unknown) => plain("agent", { type: "acp", provider: "claude", data });
const output = (data: unknown) => plain("agent", { type: "output", data });
const assistant = (blocks: unknown[]) => output({ type: "assistant", message: { role: "assistant", content: blocks } });

describe("buildTranscript", () => {
    it("keeps user text, assistant text and thinking in order", () => {
        const t = buildTranscript([
            user("hi"),
            assistant([{ type: "thinking", thinking: "hmm" }]),
            assistant([{ type: "text", text: "Hello!" }]),
        ]);
        expect(t.items.map((i) => [i.kind, "text" in i ? i.text : ""])).toEqual([
            ["user", "hi"],
            ["thinking", "hmm"],
            ["text", "Hello!"],
        ]);
    });

    it("drops empty thinking and empty assistant records", () => {
        const t = buildTranscript([assistant([{ type: "thinking", thinking: "" }]), assistant([])]);
        expect(t.items).toEqual([]);
    });

    it("attaches Claude tool results to their tool_use", () => {
        const t = buildTranscript([
            assistant([{ type: "tool_use", id: "tu1", name: "Bash", input: { command: "ls" } }]),
            output({ type: "user", message: { content: [{ type: "tool_result", tool_use_id: "tu1", content: { stdout: "a\nb", stderr: "" } }] } }),
        ]);
        expect(t.items).toHaveLength(1);
        expect(t.items[0]).toMatchObject({ kind: "tool", name: "Bash", input: { command: "ls" }, result: { text: "a\nb", isError: false } });
    });

    it("puts the images a tool returned on its call", () => {
        const image = { id: "i1", mediaKind: "image", mimeType: "image/png", name: "shot.png", path: ".halohive/uploads/artifacts/a/i1.png", origin: { source: "tool-output", toolCallId: "tu1" } };
        const data = { type: "user", message: { content: [{ type: "tool_result", tool_use_id: "tu1", content: [{ type: "text", text: "[session media]" }] }] } };
        const meta = { halohive: { kind: "session_media.v1", payload: { media: [image], unavailable: [] } } };
        const result: RawMessage = { id: "img", seq: 999, content: { t: "plain", v: { role: "agent", content: { type: "output", data }, meta } } };
        const t = buildTranscript([assistant([{ type: "tool_use", id: "tu1", name: "Read", input: { file_path: "/x/shot.png" } }]), result]);
        expect(t.items[0]).toMatchObject({ kind: "tool", callId: "tu1", images: [{ path: image.path, name: "shot.png", mimeType: "image/png" }] });
    });

    it("handles ACP tool calls and errors", () => {
        const t = buildTranscript([
            acp({ type: "tool-call", callId: "c1", name: "read", input: { path: "x" }, id: "a" }),
            acp({ type: "tool-result", callId: "c1", output: "boom", isError: true, id: "b" }),
        ]);
        expect(t.items[0]).toMatchObject({ kind: "tool", callId: "c1", result: { text: "boom", isError: true } });
    });

    it("renders and pairs Codex calls, results and image previews", () => {
        const codex = (data: unknown) => plain("agent", { type: "codex", data });
        const t = buildTranscript([
            codex({ type: "tool-call", callId: "exec-1", name: "Bash", input: { command: "ls" } }),
            codex({ type: "tool-result", callId: "exec-1", output: "done", isError: false }),
            codex({ type: "tool-call", callId: "image-1", name: "view_image", input: { path: "/tmp/shot.png", _halohive: { protocol: "codex" } } }),
            codex({ type: "tool-result", callId: "image-1", output: "viewed" }),
            codex({ type: "message", message: "Finished" }),
        ]);
        expect(t.items).toMatchObject([
            { kind: "tool", name: "Bash", result: { text: "done", isError: false } },
            { kind: "tool", name: "view_image", result: { text: "viewed" }, images: [{ path: "/tmp/shot.png", mimeType: "image/png" }] },
            { kind: "text", text: "Finished" },
        ]);
    });

    it("shows an ACP message once when Claude output already had the same text", () => {
        const t = buildTranscript([
            user("q"),
            assistant([{ type: "text", text: "Same  answer" }]),
            acp({ type: "message", message: "Same answer" }),
        ]);
        expect(t.items.filter((i) => i.kind === "text")).toHaveLength(1);
    });

    it("allows the same text again in a later turn", () => {
        const t = buildTranscript([user("a"), acp({ type: "message", message: "ok" }), user("b"), acp({ type: "message", message: "ok" })]);
        expect(t.items.filter((i) => i.kind === "text")).toHaveLength(2);
    });

    it("tracks whether a turn is running", () => {
        expect(buildTranscript([acp({ type: "task_started", id: "t" })]).working).toBe(true);
        expect(buildTranscript([acp({ type: "task_started", id: "t" }), acp({ type: "task_complete", id: "t" })]).working).toBe(false);
    });

    it("adds a notice when a turn fails", () => {
        const t = buildTranscript([acp({ type: "task_started", id: "t" }), acp({ type: "turn_failed", id: "t" })]);
        expect(t.working).toBe(false);
        expect(t.items).toEqual([expect.objectContaining({ kind: "notice", tone: "error", text: "turnFailed" })]);
    });

    it("says why a turn failed and keeps the provider's words", () => {
        const issue = { v: 1, code: "auth_error", source: "auth_error", sanitizedPreview: "Authentication required" };
        const t = buildTranscript([acp({ type: "turn_failed", id: "t", issue })]);
        expect(t.items).toEqual([expect.objectContaining({ kind: "notice", text: "turnFailedAuth", detail: "Authentication required" })]);
        expect(turnFailure({ code: "something_new" })).toEqual({ text: "turnFailed" });
    });

    it("shows one notice for a failure followed by stops", () => {
        const t = buildTranscript([
            acp({ type: "turn_failed", id: "a" }),
            acp({ type: "turn_aborted", id: "b" }),
            acp({ type: "turn_aborted", id: "c" }),
        ]);
        expect(t.items.map((i) => ("text" in i ? i.text : ""))).toEqual(["turnFailed"]);
        expect(buildTranscript([user("x"), acp({ type: "turn_aborted", id: "d" })]).items).toHaveLength(2);
    });

    it("skips sidechain records and ignores unknown content", () => {
        const t = buildTranscript([
            output({ type: "assistant", isSidechain: true, message: { content: [{ type: "text", text: "sub" }] } }),
            acp({ type: "message", message: "sub2", sidechainId: "s" }),
            { id: "x", seq: 99, content: "garbage" },
            plain("agent", { type: "event", data: { type: "ready" } }),
        ]);
        expect(t.items).toEqual([]);
    });

    it("sorts by seq regardless of input order", () => {
        const a = user("first");
        const b = acp({ type: "message", message: "second" });
        expect(buildTranscript([b, a]).items.map((i) => i.kind)).toEqual(["user", "text"]);
    });
});

describe("toolResultText", () => {
    it("flattens the common payload shapes", () => {
        expect(toolResultText("x")).toBe("x");
        expect(toolResultText([{ type: "text", text: "a" }, { type: "text", text: "b" }])).toBe("a\nb");
        expect(toolResultText({ stdout: "", stderr: "err" })).toBe("err");
        expect(toolResultText(null)).toBe("");
        expect(toolResultText({ n: 1 })).toBe('{\n  "n": 1\n}');
    });
});

describe("mergeMessages", () => {
    it("dedupes by id, newest copy wins, sorted by seq", () => {
        const merged = mergeMessages(
            [{ id: "a", seq: 2, content: 1 }, { id: "b", seq: 1, content: 1 }],
            [{ id: "a", seq: 2, content: 2 }],
        );
        expect(merged.map((m) => [m.id, m.content])).toEqual([["b", 1], ["a", 2]]);
    });
});

describe("isTurnFailure", () => {
    it("spots the failed-turn record only", () => {
        expect(isTurnFailure(acp({ type: "turn_failed", id: "t" }).content)).toBe(true);
        expect(isTurnFailure(acp({ type: "turn_aborted", id: "t" }).content)).toBe(false);
        expect(isTurnFailure(user("hi").content)).toBe(false);
    });
});

it("pairs OpenCode tool events between reasoning and assistant text", () => {
    const event = (data: unknown) => plain("agent", { type: "acp", provider: "opencode", data });
    const input = { files: [{ file_path: "file.ts", unified_diff: "@@ -1 +1 @@\n-a\n+b" }] };
    const transcript = buildTranscript([
        event({ type: "thinking", text: "Checking file" }),
        event({ type: "tool-call", name: "Diff", callId: "edit", input }),
        event({ type: "tool-result", callId: "edit", output: { status: "completed" } }),
        event({ type: "message", message: "Done" }),
    ]);
    expect(transcript.items).toMatchObject([
        { kind: "thinking", text: "Checking file" },
        { kind: "tool", name: "Diff", input, result: { isError: false } },
        { kind: "text", text: "Done" },
    ]);
});
