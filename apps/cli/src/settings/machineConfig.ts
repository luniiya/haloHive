import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';

import { parse, stringify, type TomlTable } from 'smol-toml';

import { parseBooleanEnv } from '@halohive/protocol';

/**
 * The owner's hand-edited machine config: `~/.config/halohive/config.toml`
 * (`$XDG_CONFIG_HOME/halohive/config.toml`). It holds choices a person makes about this computer;
 * `~/.halohive/settings.json` stays the CLI's own state (servers, machine ids, cursors).
 */
export type MachineConfig = Readonly<{
  terminal: Readonly<{ enabled: boolean }>;
  /** `[update] auto`: the daemon installs a newer hh from its server by itself. On unless set to false. */
  update: Readonly<{ auto: boolean }>;
  /** `[agents] order`: the agent order in the plain `hh` picker. Empty = auto (most used first). */
  agents: Readonly<{ order: readonly string[] }>;
}>;

export const DEFAULT_MACHINE_CONFIG: MachineConfig = { terminal: { enabled: false }, update: { auto: true }, agents: { order: [] } };

export function resolveMachineConfigPath(env: NodeJS.ProcessEnv, home: string = homedir()): string {
  const explicit = String(env.HALOHIVE_CONFIG_FILE ?? '').trim();
  if (explicit) return explicit;
  const xdg = String(env.XDG_CONFIG_HOME ?? '').trim();
  return join(xdg || join(home, '.config'), 'halohive', 'config.toml');
}

const table = (v: unknown): TomlTable | null =>
  v && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date) ? (v as TomlTable) : null;

const stringList = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

/** Parses config.toml text; anything missing, mistyped or unparsable falls back to the default. */
export function parseMachineConfig(text: string | null): MachineConfig {
  if (!text) return DEFAULT_MACHINE_CONFIG;
  let root: TomlTable;
  try {
    root = parse(text);
  } catch {
    return DEFAULT_MACHINE_CONFIG;
  }
  const terminal = table(root.terminal);
  return { terminal: { enabled: terminal?.enabled === true }, update: { auto: table(root.update)?.auto !== false }, agents: { order: stringList(table(root.agents)?.order) } };
}

/**
 * Whether the web app may open a shell on this machine. Off unless the owner turned it on:
 * haloHive runs agents, it is not a remote shell (ssh is for that). HALOHIVE_DAEMON_TERMINAL_ENABLED,
 * when set, overrides the file.
 */
export function terminalEnabled(env: NodeJS.ProcessEnv, config: MachineConfig): boolean {
  const raw = String(env.HALOHIVE_DAEMON_TERMINAL_ENABLED ?? '').trim();
  return raw ? parseBooleanEnv(raw, false) : config.terminal.enabled;
}

const HEADER = `# haloHive config for this computer (hh). After editing, run: hh daemon restart\n\n`;

/** New config.toml text with `[terminal] enabled` set, keeping every other key in the file. */
export function withTerminalEnabled(text: string | null, enabled: boolean): string {
  let root: TomlTable = {};
  if (text) {
    try {
      root = parse(text);
    } catch {
      root = {};
    }
  }
  const terminal = table(root.terminal) ?? {};
  const next: TomlTable = { ...root, terminal: { ...terminal, enabled } };
  return `${HEADER}# [terminal] enabled: let the web app open a shell here (off: use ssh)\n# [update] auto = false: stop the daemon from installing new hh builds by itself\n# [agents] order = ["codex", "claude"]: fixed order for the plain hh picker (default: most used first)\n${stringify(next)}\n`;
}

function readText(path: string): string | null {
  try {
    return readFileSync(path, 'utf8');
  } catch {
    return null;
  }
}

export function readMachineConfig(env: NodeJS.ProcessEnv = process.env): MachineConfig {
  return parseMachineConfig(readText(resolveMachineConfigPath(env)));
}

export function readTerminalEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return terminalEnabled(env, readMachineConfig(env));
}

/** Writes `[terminal] enabled` to config.toml; returns the file's path. */
export function writeTerminalEnabled(enabled: boolean, env: NodeJS.ProcessEnv = process.env): string {
  const path = resolveMachineConfigPath(env);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, withTerminalEnabled(readText(path), enabled), { mode: 0o600 });
  return path;
}

/** Whether config.toml already says anything about the terminal (setup asks only when it does not). */
export function terminalChoiceMade(env: NodeJS.ProcessEnv = process.env): boolean {
  const text = readText(resolveMachineConfigPath(env));
  if (!text) return false;
  try {
    return typeof table(parse(text).terminal)?.enabled === 'boolean';
  } catch {
    return false;
  }
}

/** Whether the daemon updates hh by itself (`[update] auto`, default on). HALOHIVE_AUTO_UPDATE overrides it. */
export function autoUpdateEnabled(env: NodeJS.ProcessEnv, config: MachineConfig): boolean {
  const raw = String(env.HALOHIVE_AUTO_UPDATE ?? '').trim();
  return raw ? parseBooleanEnv(raw, true) : config.update.auto;
}

export function readAutoUpdateEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return autoUpdateEnabled(env, readMachineConfig(env));
}
