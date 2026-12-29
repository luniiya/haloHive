import { memo } from "react";

import { AGENT_MARKS } from "./agentMarks";

const markIds = new Map(Object.keys(AGENT_MARKS).map((id) => [id.toLowerCase(), id]));
markIds.set("antigravity", "agy");

/** Agent id from a session flavor (`claude`, `codex`, `agy`, ...); null when there is no mark for it. */
export function agentMarkId(flavor: string | null | undefined): string | null {
    if (typeof flavor !== "string") return null;
    const id = flavor.split(":", 1)[0]?.trim().toLowerCase();
    return id ? markIds.get(id) ?? null : null;
}

/** The agent's logo in currentColor; agents without one fall back to a plain dot. */
export const AgentMark = memo(function AgentMark({ agent, size = 16, className }: { agent: string | null; size?: number; className?: string }) {
    const mark = agent ? AGENT_MARKS[agent] : undefined;
    if (!mark) return <span className={`agent-mark-dot ${className ?? ""}`} aria-hidden />;
    return (
        <svg
            className={className}
            width={size}
            height={size}
            viewBox={mark.viewBox}
            fill="currentColor"
            aria-hidden
            // static vendor marks from agentMarks.ts, never user input
            dangerouslySetInnerHTML={{ __html: mark.svg }}
        />
    );
});
