// What floats over agents in The Hive: a puff naming each tool call a working agent makes ("EDIT main.go"), rising
// and fading from its head, and drifting z's over a sleeping one. Pure, so labels and motion can be tested.

import { toolSummary } from "@/transcript/toolSummary";
import { buildTranscript } from "@/transcript/transcriptModel";
import { agentCall, type AgentCallKind } from "./messageFlightModel";

/** A tool call as the office shows it: a short label and when it arrived (ms). */
export type ToolPuff = { key: string; label: string; at: number };

/** How long a puff floats before it is gone (ms). */
export const PUFF_MS = 2600;
/** Puffs kept per session: a quick burst of calls shows as a short stream. */
export const PUFFS_KEPT = 3;

const VERBS: [RegExp, string][] = [
    [/^(multi_?)?edit|apply_?patch|str_replace|notebook_?edit/i, "EDIT"],
    [/^write|create_?file/i, "WRITE"],
    [/^read|view|cat$/i, "READ"],
    [/^(bash|shell|exec|run|terminal|command)/i, "RUN"],
    [/^(grep|glob|search|find|ls$|list)/i, "SEARCH"],
    [/^web_?(fetch|search)|fetch|browse|hwl_|bwl_/i, "WEB"],
    [/^(task|agent|spawn)/i, "AGENT"],
    [/^todo/i, "PLAN"],
];

const short = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

const bareName = (name: string) => name.replace(/^mcp__[^_]+(?:_[^_]+)*?__/, "");
const AGENT_VERBS: Record<AgentCallKind, string> = { message: "MESSAGE", spawn: "SPAWN", inspect: "CHECK" };

/** What a tool does in one word ("EDIT", "RUN", "WEB"), or null when we don't know the tool. */
export function toolVerb(name: string, input: unknown): string | null {
    const call = agentCall(name, input);
    if (call) return call.label === "stop!" ? "STOP" : AGENT_VERBS[call.kind];
    return VERBS.find(([re]) => re.test(bareName(name)))?.[1] ?? null;
}

/** "EDIT main.go", "RUN yarn", "SEARCH useStore": a verb for the tool and the file name or first word of what it works on. */
export function toolLabel(name: string, input: unknown): string {
    const verb = toolVerb(name, input) ?? short(bareName(name).toUpperCase(), 12);
    const arg = toolSummary(input).trim();
    if (!arg) return verb;
    const looksPath = /^[~./]?[^\s]*\/[^\s]*$/.test(arg) || /^[^\s/]+\.[a-z0-9]{1,6}$/i.test(arg);
    const target = looksPath ? (arg.replace(/\/+$/, "").split("/").pop() ?? arg) : (arg.split(/\s+/)[0] ?? arg);
    return `${verb} ${short(target, 18)}`;
}

/** The last tool call in a stored message, or null when it has none. */
export function lastToolCall(id: string, seq: number, content: unknown): { key: string; label: string } | null {
    const tools = buildTranscript([{ id, seq, content }]).items.filter((i) => i.kind === "tool");
    const last = tools[tools.length - 1];
    return last && last.kind === "tool" ? { key: last.callId, label: toolLabel(last.name, last.input) } : null;
}

/** Adds a call to a session's puffs (once per call id), keeping only the newest few. */
export function addPuff(puffs: readonly ToolPuff[] | undefined, call: { key: string; label: string }, at: number): ToolPuff[] {
    const list = puffs ?? [];
    if (list.some((p) => p.key === call.key)) return list as ToolPuff[];
    return [...list, { ...call, at }].slice(-PUFFS_KEPT);
}

/** Where a puff is `age` ms after it appeared: rises `rise` art px and fades out at the end; null once gone. */
export function puffAt(age: number, rise = 18): { dy: number; alpha: number } | null {
    if (age < 0 || age >= PUFF_MS) return null;
    const t = age / PUFF_MS;
    const ease = 1 - (1 - t) * (1 - t);
    const alpha = t < 0.1 ? t / 0.1 : t > 0.7 ? (1 - t) / 0.3 : 1;
    return { dy: -ease * rise, alpha };
}

/** The z's over a sleeper at `ms`: three staggered letters drifting up and right, growing and fading. */
export function zzzAt(ms: number, period = 2400): { dx: number; dy: number; size: number; alpha: number }[] {
    const out = [];
    for (let i = 0; i < 3; i++) {
        const t = (((ms / period + i / 3) % 1) + 1) % 1;
        out.push({ dx: 3 + t * 7 + Math.sin(t * 6) * 1.5, dy: -t * 14, size: 0.7 + t * 0.7, alpha: t < 0.15 ? t / 0.15 : 1 - (t - 0.15) / 0.85 });
    }
    return out.sort((a, b) => b.dy - a.dy);
}

/** True when any session made a file-writing call (WRITE or EDIT) within the last `ms`: the printer's cue. */
export function wroteRecently(puffs: Readonly<Record<string, readonly ToolPuff[]>>, now: number, ms: number): boolean {
    return Object.values(puffs).some((list) => list.some((p) => /^(WRITE|EDIT)\b/.test(p.label) && now - p.at >= 0 && now - p.at < ms));
}
