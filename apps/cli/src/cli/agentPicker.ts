import chalk from 'chalk';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { listAvailableAgentIds } from '@/capabilities/snapshots/cliSnapshot';
import { configuration } from '@/configuration';
import { readMachineConfig } from '@/settings/machineConfig';

import { movePicker, parseAgentUsage, pickerKey, rankAgents, withAgentUse } from './agentPickerModel';

const usagePath = () => join(configuration.happyHomeDir, 'agent-usage.json');

function readUsage(): Record<string, number> {
  try {
    return parseAgentUsage(readFileSync(usagePath(), 'utf8'));
  } catch {
    return {};
  }
}

/** Counts one start of `agentId` on this machine (ranks the plain `hh` picker). Never throws. */
export function recordAgentUse(agentId: string): void {
  try {
    const path = usagePath();
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, JSON.stringify({ counts: withAgentUse(readUsage(), agentId) }, null, 2), { mode: 0o600 });
  } catch {
    // ranking is a nicety; starting the agent matters more
  }
}

/** Arrow-key list on the terminal; resolves with the chosen item, or null on esc/q/ctrl-c. */
function choose(items: readonly string[]): Promise<string | null> {
  const out = process.stdout;
  let index = 0;
  const lines = items.length + 2;
  const draw = (first: boolean) => {
    if (!first) out.write(`\u001b[${lines}A`);
    out.write(`\u001b[2K${chalk.bold('Start which agent?')}\n`);
    items.forEach((item, i) => out.write(`\u001b[2K${i === index ? chalk.magenta(`> ${item}`) : `  ${item}`}\n`));
    out.write(`\u001b[2K${chalk.dim('↑↓ move • enter start • esc quit')}\n`);
  };
  return new Promise((resolve) => {
    const stdin = process.stdin;
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');
    out.write('\u001b[?25l');
    draw(true);
    const done = (value: string | null) => {
      stdin.off('data', onData);
      stdin.setRawMode(false);
      stdin.pause();
      out.write('\u001b[?25h');
      resolve(value);
    };
    const onData = (data: string) => {
      const key = pickerKey(data);
      if (key === 'enter') return done(items[index] ?? null);
      if (key === 'cancel') return done(null);
      index = movePicker(index, key, items.length);
      draw(false);
    };
    stdin.on('data', onData);
  });
}

/**
 * Plain `hh` on a terminal: pick one of the agents installed here, ranked by use (or by
 * config.toml `[agents] order`). Returns the agent id, null when cancelled, or undefined when there
 * is nothing to choose (no TTY, no agent found) so the caller keeps its default.
 */
export async function pickAgentInteractively(): Promise<string | null | undefined> {
  if (!process.stdin.isTTY || !process.stdout.isTTY) return undefined;
  const available = await listAvailableAgentIds();
  if (available.length === 0) return undefined;
  const ranked = rankAgents({ available, usage: readUsage(), order: readMachineConfig().agents.order });
  if (ranked.length === 1) return ranked[0];
  return await choose(ranked);
}
