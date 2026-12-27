import {
    parseHaloHiveToolsShellBridgeCommand,
    type HaloHiveToolsShellBridgeCommand,
} from '@halohive/protocol';

import { extractShellCommand } from '@halohive/protocol';

type UnknownRecord = Record<string, unknown>;

function asRecord(value: unknown): UnknownRecord | null {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    return value as UnknownRecord;
}

function isShellBridgeCommand(value: unknown): value is HaloHiveToolsShellBridgeCommand {
    const record = asRecord(value);
    if (!record) return false;
    if (record.kind !== 'list' && record.kind !== 'call') return false;
    return typeof record.rawCommand === 'string';
}

export function extractHaloHiveToolsShellBridgeCommand(input: unknown): HaloHiveToolsShellBridgeCommand | null {
    const record = asRecord(input);
    const embedded = record?.halohiveToolsShellBridge;
    if (isShellBridgeCommand(embedded)) return embedded;

    const command = extractShellCommand(input);
    if (!command) return null;
    return parseHaloHiveToolsShellBridgeCommand(command);
}
