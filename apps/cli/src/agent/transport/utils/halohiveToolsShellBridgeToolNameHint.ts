import type { HaloHiveToolsShellBridgeCommand } from '@halohive/protocol';
import { isChangeTitleToolNameAlias } from '@halohive/protocol/tools/v2';
import { parseTrustedHaloHiveToolsShellBridgeCommand } from '@/agent/tools/halohiveTools/runtime/buildHaloHiveToolsShellBridgeCommand';

type UnknownRecord = Record<string, unknown>;

function asRecord(value: unknown): UnknownRecord | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  return value as UnknownRecord;
}

function canonicalizeBridgeCommand(command: HaloHiveToolsShellBridgeCommand): string | null {
  if (command.kind !== 'call') return null;

  if (command.source === 'halohive') {
    if (command.tool.includes('/')) return null;
    if (isChangeTitleToolNameAlias(command.tool)) return 'change_title';
    return command.tool;
  }

  if (command.source === 'custom' && command.tool.includes('/')) {
    const [serverId, ...toolParts] = command.tool.split('/').filter(Boolean);
    if (!serverId || toolParts.length === 0) return null;
    return `mcp__${serverId}__${toolParts.join('__')}`;
  }

  return `mcp__${command.source}__${command.tool.replaceAll('/', '__')}`;
}

export function extractHaloHiveToolsShellBridgeToolNameHint(input: Record<string, unknown>): string | null {
  const record = asRecord(input);
  if (!record) return null;

  const rawCommand =
    typeof record.command === 'string'
      ? record.command
      : typeof record.cmd === 'string'
        ? record.cmd
        : null;

  const parsed = rawCommand ? parseTrustedHaloHiveToolsShellBridgeCommand(rawCommand) : null;
  if (!parsed) return null;

  return canonicalizeBridgeCommand(parsed);
}
