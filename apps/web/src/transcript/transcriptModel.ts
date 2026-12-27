import { readDisplayText, readFileChips, type FileChip } from "@/sessions/attachmentsModel";
import { readToolMedia, toolImageFromReadInput, type ToolImage } from "./mediaModel";
/**
 * Turns stored session messages into a flat list of display items.
 *
 * Stored content is `{ t: "plain", v: { role, content } }`. Agent content comes in three shapes:
 * - `output`: raw Claude Code JSONL records (assistant blocks, user tool results)
 * - `acp` / `codex`: provider events (message, thinking, tool-call, tool-result, turn markers)
 * - `event`: session events (ready, switch, info message)
 * A Claude turn can mix `output` and `acp`, so text that appears in both is kept once.
 * Sidechain (sub-agent) records are left out for now.
 */

export type ToolResult = { text: string; isError: boolean };

export type TranscriptItem =
    | { kind: "user"; key: string; seq: number; text: string; pending?: boolean; sending?: boolean; files?: FileChip[] }
    | { kind: "text"; key: string; seq: number; text: string }
    | { kind: "thinking"; key: string; seq: number; text: string }
    | { kind: "tool"; key: string; seq: number; callId: string; name: string; input: unknown; result: ToolResult | null; images?: ToolImage[] }
    | { kind: "notice"; key: string; seq: number; text: string; tone: "info" | "error"; detail?: string };

export type Transcript = {
    items: TranscriptItem[];
    /** A turn started and has not finished yet. */
    working: boolean;
};

export type RawMessage = { id: string; seq: number; content: unknown };

type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown): string | null => (typeof v === "string" ? v : null);

/** Flattens a tool result payload (string, content blocks, or {stdout, stderr}) to text. */
export function toolResultText(value: unknown): string {
    if (typeof value === "string") return value;
    if (Array.isArray(value)) {
        return value
            .map((part) => (isRec(part) && typeof part.text === "string" ? part.text : typeof part === "string" ? part : ""))
            .filter(Boolean)
            .join("\n");
    }
    if (isRec(value)) {
        const out = [str(value.stdout), str(value.stderr)].filter((s) => s && s.length > 0);
        if (out.length > 0) return out.join("\n");
        if (typeof value.output === "string") return value.output;
        if (typeof value.text === "string") return value.text;
        if (typeof value.content === "string" || Array.isArray(value.content)) return toolResultText(value.content);
    }
    if (value === undefined || value === null) return "";
    try {
        return JSON.stringify(value, null, 2);
    } catch {
        return String(value);
    }
}

const normalizeText = (s: string) => s.replace(/\s+/g, " ").trim();

const FAILURE_TEXT: Record<string, string> = {
    auth_error: "turnFailedAuth",
    usage_limit: "turnFailedLimit",
    permission_blocked: "turnFailedBlocked",
    provider_process_exit: "turnFailedExited",
    provider_process_exit_after_switch: "turnFailedExited",
    dependency_failure: "turnFailedMissing",
};

/** Why a turn failed, from the runtime issue the CLI attaches: a message key and the provider's own words. */
export function turnFailure(issue: unknown): { text: string; detail?: string } | null {
    if (!isRec(issue)) return null;
    const code = str(issue.code) ?? str(issue.source) ?? "";
    const text = FAILURE_TEXT[code] ?? FAILURE_TEXT[str(issue.source) ?? ""] ?? "turnFailed";
    const detail = str(issue.sanitizedPreview)?.trim();
    return { text, ...(detail ? { detail } : {}) };
}

export function buildTranscript(messages: readonly RawMessage[]): Transcript {
    const sorted = [...messages].sort((a, b) => a.seq - b.seq);
    const items: TranscriptItem[] = [];
    const tools = new Map<string, Extract<TranscriptItem, { kind: "tool" }>>();
    let turnTexts = new Set<string>();
    let working = false;
    const turnEnds = new Set<TranscriptItem>();
    // images the tools returned, by tool call; set on the calls once all messages are read
    const media = new Map<string, ToolImage[]>();

    const pushText = (kind: "text" | "thinking", key: string, seq: number, text: string) => {
        if (!text.trim()) return;
        if (kind === "text") {
            const norm = normalizeText(text);
            if (turnTexts.has(norm)) return;
            turnTexts.add(norm);
        }
        items.push({ kind, key, seq, text });
    };

    const pushTool = (key: string, seq: number, callId: string, name: string, input: unknown) => {
        if (tools.has(callId)) return;
        const item = { kind: "tool" as const, key, seq, callId, name, input, result: null };
        tools.set(callId, item);
        items.push(item);
    };

    const attachResult = (callId: string, output: unknown, isError: boolean) => {
        const tool = tools.get(callId);
        if (tool) tool.result = { text: toolResultText(output), isError };
    };

    for (const msg of sorted) {
        const outer = msg.content;
        if (!isRec(outer) || outer.t !== "plain" || !isRec(outer.v)) continue;
        for (const m of readToolMedia(outer.v.meta)) media.set(m.toolCallId, [...(media.get(m.toolCallId) ?? []), m.image]);
        const role = outer.v.role;
        const content = outer.v.content;
        if (!isRec(content)) continue;

        if (role === "user") {
            const text = content.type === "text" ? str(content.text) : null;
            if (text !== null) {
                const files = readFileChips(outer.v.meta);
                items.push({ kind: "user", key: msg.id, seq: msg.seq, text: readDisplayText(text, outer.v.meta), ...(files.length ? { files } : {}) });
                turnTexts = new Set();
            }
            continue;
        }
        if (role !== "agent") continue;

        if (content.type === "output" && isRec(content.data)) {
            const data = content.data;
            if (data.isSidechain === true) continue;
            const message = isRec(data.message) ? data.message : null;
            const blocks = message && Array.isArray(message.content) ? message.content : [];
            blocks.forEach((block, i) => {
                if (!isRec(block)) return;
                const key = `${msg.id}:${i}`;
                if (data.type === "assistant") {
                    if (block.type === "text") pushText("text", key, msg.seq, str(block.text) ?? "");
                    else if (block.type === "thinking") pushText("thinking", key, msg.seq, str(block.thinking) ?? "");
                    else if (block.type === "tool_use" && typeof block.id === "string") {
                        pushTool(key, msg.seq, block.id, str(block.name) ?? "tool", block.input);
                    }
                } else if (data.type === "user" && block.type === "tool_result" && typeof block.tool_use_id === "string") {
                    attachResult(block.tool_use_id, block.content, block.is_error === true);
                }
            });
            continue;
        }

        if ((content.type === "acp" || content.type === "codex") && isRec(content.data)) {
            const data = content.data;
            if (typeof data.sidechainId === "string") continue;
            switch (data.type) {
                case "message":
                    pushText("text", msg.id, msg.seq, str(data.message) ?? "");
                    break;
                case "reasoning":
                    pushText("thinking", msg.id, msg.seq, str(data.message) ?? "");
                    break;
                case "thinking":
                    pushText("thinking", msg.id, msg.seq, str(data.text) ?? "");
                    break;
                case "tool-call":
                    if (typeof data.callId === "string") pushTool(msg.id, msg.seq, data.callId, str(data.name) ?? "tool", data.input);
                    break;
                case "tool-result":
                case "tool-call-result":
                    if (typeof data.callId === "string") attachResult(data.callId, data.output, data.isError === true);
                    break;
                case "task_started":
                    working = true;
                    break;
                case "task_complete":
                    working = false;
                    break;
                case "turn_failed":
                case "turn_aborted":
                case "turn_cancelled": {
                    working = false;
                    const failed = data.type === "turn_failed";
                    // one failure is often followed by a stop per queued turn: show only the first notice
                    const prev = items[items.length - 1];
                    if (!failed && prev && turnEnds.has(prev)) break;
                    const why = failed ? turnFailure(data.issue) : null;
                    const notice: TranscriptItem = {
                        kind: "notice",
                        key: msg.id,
                        seq: msg.seq,
                        text: why?.text ?? (failed ? "turnFailed" : "turnStopped"),
                        tone: failed ? "error" : "info",
                        ...(why?.detail ? { detail: why.detail } : {}),
                    };
                    items.push(notice);
                    turnEnds.add(notice);
                    break;
                }
            }
            continue;
        }

        if (content.type === "event" && isRec(content.data)) {
            const data = content.data;
            if (data.type === "message" && typeof data.message === "string") {
                items.push({ kind: "notice", key: msg.id, seq: msg.seq, text: data.message, tone: "info" });
            }
            // "ready" and "switch" carry no text worth showing.
        }
    }

    for (const [callId, images] of media) {
        const tool = tools.get(callId);
        if (tool) tool.images = images;
    }
    for (const tool of tools.values()) {
        if (tool.images?.length || tool.result?.isError) continue;
        const img = toolImageFromReadInput(tool.name, tool.input);
        if (img) tool.images = [img];
    }
    return { items, working };
}

/** Merges fetched/streamed messages by id, keeping the newest copy of each. */
export function mergeMessages<T extends RawMessage>(current: readonly T[], incoming: readonly T[]): T[] {
    const byId = new Map(current.map((m) => [m.id, m]));
    for (const m of incoming) byId.set(m.id, m);
    return [...byId.values()].sort((a, b) => a.seq - b.seq);
}

/** True for the record the CLI writes when a turn failed (the agent never answered). */
export function isTurnFailure(content: unknown): boolean {
    if (!isRec(content) || content.t !== "plain" || !isRec(content.v) || !isRec(content.v.content)) return false;
    const inner = content.v.content;
    return inner.type === "acp" && isRec(inner.data) && inner.data.type === "turn_failed";
}
