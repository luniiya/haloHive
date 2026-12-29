export const agents = ['claude', 'codex', 'opencode', 'agy', 'gemini', 'kimi'] as const;
export type Agent = typeof agents[number];

export function agentName(value: unknown): Agent | undefined {
  return agents.find(agent => agent === value);
}

export function resumeArgs(agent: Agent): string[] {
  switch (agent) {
    case 'codex': return ['resume', '--last'];
    case 'gemini': return ['--resume', 'latest'];
    default: return ['--continue'];
  }
}

export function parseLegacyMeta(raw: string) {
  const fields = new Map<string, string>();
  for (const line of raw.split(/\r?\n/)) {
    const split = line.indexOf('=');
    if (split > 0) fields.set(line.slice(0, split), line.slice(split + 1));
  }
  const icon = fields.get('icon')?.trim();
  const created = new Date(Number(fields.get('created')) * 1000);
  return {
    chatIcon: icon && icon !== '⬜' ? icon : undefined,
    title: fields.get('title'),
    workspace: fields.get('workspace'),
    directory: fields.get('directory'),
    agent: agentName(fields.get('engine')),
    created: created.getTime() > 0 ? created.toISOString() : undefined,
    pinned: fields.get('pinned') === 'true',
    started: fields.get('started') !== 'false',
  };
}
