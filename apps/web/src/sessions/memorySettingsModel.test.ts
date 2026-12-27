import { describe, expect, it } from "vitest";

import { memoryStatus, memoryView, parseCount, withMemoryChange } from "./memorySettingsModel";

describe("memoryView", () => {
    it("reads defaults from nothing and junk", () => {
        const v = memoryView(null);
        expect(v).toMatchObject({ enabled: false, indexMode: "hints", backfill: "new_only", coverage: "full", embeddings: "disabled", budgetLightMb: 250, budgetDeepMb: 1500 });
        expect(v.content).toEqual({ includeUserMessages: true, includeAssistantMessages: true, includeReasoning: false, includeToolSummaries: false, includeToolOutputs: false });
        expect(memoryView({ indexMode: "x", coveragePolicy: { type: "latest_days", days: -2 } })).toMatchObject({ indexMode: "hints", coverage: "latest_days", coverageDays: 30 });
    });

    it("reads embedding presets, custom models and the legacy shape", () => {
        expect(memoryView({ embeddings: { mode: "preset", presetId: "quality" } }).embeddings).toBe("quality");
        expect(memoryView({ embeddings: { mode: "custom", custom: { kind: "openai_compatible" } } }).embeddings).toBe("custom");
        expect(memoryView({ embeddings: { enabled: true, provider: "local_transformers" } }).embeddings).toBe("balanced");
    });
});

describe("withMemoryChange", () => {
    const base = { v: 1, enabled: true, enabledAtMs: 5, hints: { maxRunsPerHour: 3 }, contentPolicy: { includeReasoning: true }, embeddings: { mode: "custom", custom: { kind: "x" }, blend: { ftsWeight: 1 } } };

    it("changes one field and keeps everything else", () => {
        const out = withMemoryChange(base, { content: "includeToolOutputs", on: true });
        expect(out).toMatchObject({ enabledAtMs: 5, hints: { maxRunsPerHour: 3 }, contentPolicy: { includeReasoning: true, includeToolOutputs: true } });
        expect(withMemoryChange(null, { enabled: true })).toEqual({ v: 1, enabled: true });
        expect(withMemoryChange(base, { budget: "deep", mb: 0 }).budgets).toEqual({ maxDiskMbDeep: 1 });
    });

    it("writes coverage with its number and embeddings without losing the custom model", () => {
        expect(withMemoryChange(base, { coverage: "latest_days", days: 7 }).coveragePolicy).toEqual({ type: "latest_days", days: 7 });
        expect(withMemoryChange(base, { coverage: "latest_messages" }).coveragePolicy).toEqual({ type: "latest_messages", maxSemanticMessagesPerSession: 1000 });
        expect(withMemoryChange(base, { coverage: "full" }).coveragePolicy).toEqual({ type: "full" });
        expect(withMemoryChange(base, { embeddings: "long_context" }).embeddings).toEqual({ mode: "preset", presetId: "long_context", custom: { kind: "x" }, blend: { ftsWeight: 1 } });
        expect(memoryView(withMemoryChange(base, { embeddings: "disabled" })).embeddings).toBe("disabled");
    });

    it("parses typed counts", () => {
        expect(parseCount(" 42 ")).toBe(42);
        expect(parseCount("4.5")).toBeNull();
        expect(parseCount("")).toBeNull();
    });
});

describe("memoryStatus", () => {
    it("summarizes the daemon status", () => {
        expect(memoryStatus({})).toBeNull();
        expect(
            memoryStatus({ v: 1, enabled: true, tier1DbBytes: 100, deepDbBytes: null, indexContent: { searchableSessionCount: 4, lastIndexedAtMs: 9 }, queue: { queuedSessionCount: 2, indexingSessionCount: 1, failedSessionCount: 1 }, worker: { state: "indexing" } }),
        ).toEqual({ state: "indexing", sessions: 4, queued: 3, failed: 1, bytes: 100, lastIndexedAt: 9, embeddings: null });
    });
});
