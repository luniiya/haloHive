import {
    parseHaloHiveToolsShellBridgeCommand,
    type HaloHiveToolsShellBridgeCommand,
} from '@halohive/protocol';
import { isChangeTitleToolNameAlias } from '@halohive/protocol/tools/v2';

type UnknownRecord = Record<string, unknown>;

function asRecord(value: unknown): UnknownRecord | null {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    return value as UnknownRecord;
}

function isHaloHiveToolsShellBridgeCommand(value: unknown): value is HaloHiveToolsShellBridgeCommand {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
    const record = value as Record<string, unknown>;
    if (record.kind !== 'call' && record.kind !== 'list') return false;
    return typeof record.rawCommand === 'string';
}

export function extractHaloHiveToolsShellBridgeCall(rawInput: unknown): Extract<HaloHiveToolsShellBridgeCommand, { kind: 'call' }> | null {
    const record = asRecord(rawInput);
    const embedded = record?.halohiveToolsShellBridge;
    const rawCommand =
        typeof record?.command === 'string'
            ? record.command
            : typeof record?.cmd === 'string'
                ? record.cmd
                : null;
    const command =
        isHaloHiveToolsShellBridgeCommand(embedded)
            ? embedded
            : rawCommand
                ? parseHaloHiveToolsShellBridgeCommand(rawCommand)
                : null;
    if (!command || command.kind !== 'call') return null;
    return command;
}

export function resolveCanonicalToolNameFromHaloHiveToolsShellBridge(rawInput: unknown): string | null {
    const command = extractHaloHiveToolsShellBridgeCall(rawInput);
    if (!command) return null;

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

export function extractCanonicalInputFromHaloHiveToolsShellBridge(rawInput: unknown): unknown | null {
    const command = extractHaloHiveToolsShellBridgeCall(rawInput);
    if (!command) return null;
    const args =
        command.args && typeof command.args === 'object' && !Array.isArray(command.args)
            ? { ...(command.args as Record<string, unknown>) }
            : command.args != null
                ? { value: command.args }
                : {};
    return {
        ...args,
        halohiveToolsShellBridge: command,
    };
}
