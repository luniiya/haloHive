/**
 * Plain `hh` on a terminal: a picker of the agents installed here. The order is the owner's
 * config.toml `[agents] order` when set, otherwise auto: most started first, ties in catalog order.
 */
export type AgentUsage = Readonly<Record<string, number>>;

export function rankAgents(params: Readonly<{
  available: readonly string[];
  usage: AgentUsage;
  order?: readonly string[];
}>): string[] {
  const { available, usage } = params;
  const pinned = (params.order ?? []).filter((id, i, all) => available.includes(id) && all.indexOf(id) === i);
  const rest = available
    .filter((id) => !pinned.includes(id))
    .map((id, index) => ({ id, index, uses: usage[id] ?? 0 }))
    .sort((a, b) => b.uses - a.uses || a.index - b.index)
    .map((entry) => entry.id);
  return [...pinned, ...rest];
}

export function parseAgentUsage(text: string | null): Record<string, number> {
  if (!text) return {};
  try {
    const raw = JSON.parse(text) as unknown;
    const counts = (raw as { counts?: unknown } | null)?.counts;
    if (!counts || typeof counts !== 'object' || Array.isArray(counts)) return {};
    const out: Record<string, number> = {};
    for (const [id, n] of Object.entries(counts)) {
      if (typeof n === 'number' && Number.isFinite(n) && n > 0) out[id] = Math.floor(n);
    }
    return out;
  } catch {
    return {};
  }
}

export function withAgentUse(usage: AgentUsage, agentId: string): Record<string, number> {
  return { ...usage, [agentId]: (usage[agentId] ?? 0) + 1 };
}

export type PickerKey = 'up' | 'down' | 'enter' | 'cancel' | 'other';

/** Maps raw stdin bytes to a picker action (arrows, j/k, enter, esc/q/ctrl-c). */
export function pickerKey(data: string): PickerKey {
  if (data === '\u001b[A' || data === 'k' || data === '\u001bOA') return 'up';
  if (data === '\u001b[B' || data === 'j' || data === '\u001bOB' || data === '\t') return 'down';
  if (data === '\r' || data === '\n') return 'enter';
  if (data === '\u0003' || data === '\u001b' || data === 'q') return 'cancel';
  return 'other';
}

export function movePicker(index: number, key: PickerKey, length: number): number {
  if (length === 0) return 0;
  if (key === 'up') return (index - 1 + length) % length;
  if (key === 'down') return (index + 1) % length;
  return index;
}
