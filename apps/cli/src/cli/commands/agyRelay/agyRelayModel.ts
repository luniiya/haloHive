import { createHash } from 'node:crypto';

export type RelayStep = { step_index: number; source: string; type: string; status?: string; content?: string; tool_calls?: { name: string; args?: unknown }[] };
export type RelayState = { sessionId: string; encryptionMode: 'plain' | 'e2ee'; dataEncryptionKeyBase64?: string; lastStepIndex: number; tmuxTarget: string; conversationId: string; path: string; injectedHashes?: { hash: string; time: number }[] };

export function parseStep(line: string): RelayStep | null {
  try {
    const value = JSON.parse(line);
    if (!value || !Number.isSafeInteger(value.step_index) || value.step_index < 0 || typeof value.source !== 'string' || typeof value.type !== 'string') return null;
    return value;
  } catch { return null; }
}
export function extractUserRequest(content: string): string {
  const matches = [...content.matchAll(/<USER_REQUEST>([\s\S]*?)<\/USER_REQUEST>/g)];
  return matches.length ? matches.map(match => match[1].trim()).join('\n\n') : content.trim();
}
export function normalizeText(text: string): string { return text.replace(/\r\n/g, '\n').trim(); }
export function textHash(text: string): string { return createHash('sha256').update(normalizeText(text)).digest('hex'); }
export function consumeDuplicate(entries: { hash: string; time: number }[], text: string, now: number, windowMs = 120_000): boolean {
  for (let i = entries.length - 1; i >= 0; i--) if (now - entries[i].time > windowMs) entries.splice(i, 1);
  const index = entries.findIndex(entry => entry.hash === textHash(text));
  if (index < 0) return false;
  entries.splice(index, 1); return true;
}
function decodeArgument(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  try { return JSON.parse(value); } catch { return value; }
}

export function plannerCalls(step: RelayStep, localId: string) {
  if (!Array.isArray(step.tool_calls)) return [];
  return step.tool_calls.flatMap((call, index) => {
    if (!call || typeof call.name !== 'string' || !call.name.trim()) return [];
    const args = decodeArgument(call.args);
    const record = args && typeof args === 'object' && !Array.isArray(args) ? args : {};
    const input = Object.fromEntries(Object.entries(record).map(([key, value]) => [key, decodeArgument(value)]));
    const callId = `${localId}-tool-${index}`;
    return [{ type: 'tool-call' as const, id: callId, callId, name: call.name, input }];
  });
}

export type RelayToolCall = ReturnType<typeof plannerCalls>[number];

export function tmuxCommands(target: string, buffer: string): string[][] {
  return [['load-buffer', '-b', buffer, '-'], ['paste-buffer', '-p', '-d', '-b', buffer, '-t', target], ['send-keys', '-t', target, 'Enter']];
}
export async function startDuplexVoice(target: string, nextBuffer: () => string, tmux: (args: string[], input?: string) => Promise<unknown>): Promise<void> {
  for (const text of ['/voice duplex on', '/voice live']) {
    const commands = tmuxCommands(target, nextBuffer());
    for (let i = 0; i < commands.length; i++) await tmux(commands[i]!, i === 0 ? text : undefined);
  }
}
export function parseState(value: unknown): RelayState {
  if (!value || typeof value !== 'object') throw new Error('Invalid relay state');
  const v = value as Record<string, unknown>;
  if (typeof v.sessionId !== 'string' || !v.sessionId || !['plain','e2ee'].includes(String(v.encryptionMode)) || !Number.isSafeInteger(v.lastStepIndex) || (v.lastStepIndex as number) < -1 || typeof v.tmuxTarget !== 'string' || typeof v.conversationId !== 'string' || typeof v.path !== 'string') throw new Error('Invalid relay state');
  return v as RelayState;
}
