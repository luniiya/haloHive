/**
 * Runs of agent actions (tool calls, thinking) between messages collapse into one line of pills:
 * newest on the right, older ones scroll off to the left.
 */
import { toolSummary } from "./toolSummary";
import type { TranscriptItem } from "./transcriptModel";

export type Step = Extract<TranscriptItem, { kind: "tool" | "thinking" }>;

export type Block = { kind: "item"; item: TranscriptItem } | { kind: "activity"; key: string; steps: Step[] };

const isStep = (item: TranscriptItem): item is Step => item.kind === "tool" || item.kind === "thinking";

/** Groups consecutive steps; every other item stays on its own. A group is keyed by its first step. */
export function groupActivity(items: readonly TranscriptItem[]): Block[] {
    const out: Block[] = [];
    for (const item of items) {
        const last = out[out.length - 1];
        if (!isStep(item)) out.push({ kind: "item", item });
        else if (last?.kind === "activity") last.steps.push(item);
        else out.push({ kind: "activity", key: `activity-${item.key}`, steps: [item] });
    }
    return out;
}

export type StepState = "running" | "failed" | "done";

export function stepState(step: Step): StepState {
    if (step.kind === "thinking") return "done";
    if (step.result === null) return "running";
    return step.result.isError ? "failed" : "done";
}

/**
 * Pill text: the full summary, cut by CSS. A path is flagged so it is cut from the left and its
 * file name stays visible when the pill is narrow.
 */
export function pillArg(step: Step, home?: string): { text: string; path: boolean } {
    if (step.kind === "thinking") return { text: "", path: false };
    const text = toolSummary(step.input, home);
    return { text, path: /^[~./]?[^\s]*\/[^\s]+$/.test(text) };
}
