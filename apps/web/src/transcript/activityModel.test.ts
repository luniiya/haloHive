import { describe, expect, it } from "vitest";

import { groupActivity, pillArg, stepState, type Step } from "./activityModel";
import type { TranscriptItem } from "./transcriptModel";

const tool = (key: string, input: unknown, result: Extract<Step, { kind: "tool" }>["result"] = { text: "", isError: false }): TranscriptItem => ({ kind: "tool", key, seq: 1, callId: key, name: "Read", input, result });
const text = (key: string): TranscriptItem => ({ kind: "text", key, seq: 1, text: "hi" });
const think = (key: string): TranscriptItem => ({ kind: "thinking", key, seq: 1, text: "hmm" });

describe("groupActivity", () => {
    it("folds consecutive tools and thinking into one block between messages", () => {
        const blocks = groupActivity([text("a"), tool("t1", {}), think("th"), tool("t2", {}), text("b"), tool("t3", {})]);
        expect(blocks.map((b) => (b.kind === "activity" ? `${b.key}:${b.steps.length}` : b.item.key))).toEqual(["a", "activity-t1:3", "b", "activity-t3:1"]);
    });
});

describe("stepState", () => {
    it("reads running, failed and done", () => {
        expect(stepState(tool("a", {}, null) as Step)).toBe("running");
        expect(stepState(tool("a", {}, { text: "x", isError: true }) as Step)).toBe("failed");
        expect(stepState(tool("a", {}) as Step)).toBe("done");
        expect(stepState(think("t") as Step)).toBe("done");
    });
});

describe("pillArg", () => {
    it("keeps the full summary and flags paths", () => {
        expect(pillArg(tool("a", { file_path: "/mnt/x/apps/web/Composer.tsx" }) as Step)).toEqual({ text: "/mnt/x/apps/web/Composer.tsx", path: true });
        expect(pillArg(tool("a", { file_path: "/home/u/notes.md" }) as Step, "/home/u")).toEqual({ text: "~/notes.md", path: true });
        expect(pillArg(tool("a", { command: "cd /mnt && ls" }) as Step)).toEqual({ text: "cd /mnt && ls", path: false });
        expect(pillArg(think("t") as Step)).toEqual({ text: "", path: false });
    });
});
