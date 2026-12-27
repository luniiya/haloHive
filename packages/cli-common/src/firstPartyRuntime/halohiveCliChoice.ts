import { readFileSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

import { joinPathForPathShape } from '../path/pathShape.js';
import { resolveHappyHomeDirFromEnvironment } from '../providers/resolveHappyHomeDir.js';

/**
 * Which haloHive CLI this computer runs (plan R12): the one this app installs and keeps first on
 * PATH (`managed`), or a `halohive` the user installed themselves (`own`, with the path of that CLI).
 *
 * One answer per haloHive home, recorded beside the managed layout's other records
 * (`current.version`, `default-cli-release-channel.json`), so every haloHive app on this computer and
 * every bootstrap task resolves the same CLI. No record means nobody was asked: a computer with no
 * other `halohive` keeps the managed default without a question.
 */
export type HaloHiveCliChoice =
  | Readonly<{ mode: 'managed' }>
  | Readonly<{ mode: 'own'; command: string }>;

export function resolveHaloHiveCliChoiceStatePath(params: Readonly<{
  processEnv?: NodeJS.ProcessEnv;
}> = {}): string {
  return joinPathForPathShape(resolveHappyHomeDirFromEnvironment(params.processEnv ?? process.env), 'cli-choice.json');
}

function parseHaloHiveCliChoice(raw: string): HaloHiveCliChoice | null {
  const parsed: unknown = JSON.parse(raw);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  const record = parsed as Record<string, unknown>;
  if (record.mode === 'managed') return { mode: 'managed' };
  const command = typeof record.command === 'string' ? record.command.trim() : '';
  return record.mode === 'own' && command ? { mode: 'own', command } : null;
}

/** The recorded choice; `null` when none was recorded or the record cannot be read as one. */
export function readHaloHiveCliChoiceSync(params: Readonly<{
  processEnv?: NodeJS.ProcessEnv;
}> = {}): HaloHiveCliChoice | null {
  try {
    return parseHaloHiveCliChoice(readFileSync(resolveHaloHiveCliChoiceStatePath(params), 'utf8'));
  } catch {
    return null;
  }
}

export async function writeHaloHiveCliChoice(params: Readonly<{
  choice: HaloHiveCliChoice;
  processEnv?: NodeJS.ProcessEnv;
}>): Promise<void> {
  const statePath = resolveHaloHiveCliChoiceStatePath(params);
  const payload = params.choice.mode === 'own'
    ? { mode: 'own', command: params.choice.command }
    : { mode: 'managed' };
  await mkdir(dirname(statePath), { recursive: true });
  await writeFile(statePath, `${JSON.stringify(payload)}\n`, 'utf8');
}
