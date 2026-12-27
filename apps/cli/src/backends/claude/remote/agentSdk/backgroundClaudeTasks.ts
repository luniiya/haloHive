/**
 * Moves the running foreground tasks of a Claude Agent SDK query (Bash commands and subagents) to the
 * background, the same as pressing Ctrl+B in the Claude Code terminal: each blocking tool call returns
 * at once with a "running in the background" result, the turn goes on, and the task keeps running and
 * reports through a task notification when it ends.
 *
 * Newer SDKs expose `query.backgroundTasks()`. Older ones lack the method but still forward any
 * control request to the CLI, so the `background_tasks` request is sent through `request()`;
 * a Claude Code CLI that understands it does the work.
 *
 * Returns true when at least one task was moved, false when nothing was running in the foreground.
 */
export async function backgroundClaudeTasks(query: unknown, toolUseId?: string): Promise<boolean> {
    const q = query as {
        backgroundTasks?: (toolUseId?: string) => Promise<boolean>;
        request?: (request: Record<string, unknown>) => Promise<{ response?: { backgrounded?: boolean } } | undefined>;
    } | null | undefined;
    if (!q) throw new Error('No running Claude query');
    if (typeof q.backgroundTasks === 'function') return await q.backgroundTasks(toolUseId);
    if (typeof q.request === 'function') {
        const result = await q.request({ subtype: 'background_tasks', ...(toolUseId ? { tool_use_id: toolUseId } : {}) });
        return result?.response?.backgrounded ?? true;
    }
    throw new Error('This Claude SDK cannot move tasks to the background');
}
