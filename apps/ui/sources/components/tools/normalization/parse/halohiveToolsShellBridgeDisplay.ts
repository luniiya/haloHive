import type { HaloHiveToolsShellBridgeCommand } from '@halohive/protocol';

export function getHaloHiveToolsShellBridgeDisplay(command: HaloHiveToolsShellBridgeCommand): {
    titleCommand: string;
    description: string;
    subtitle: string;
} {
    if (command.kind === 'list') {
        return {
            titleCommand: 'list',
            description: 'halohive.tools',
            subtitle: 'halohive.tools.list',
        };
    }

    return {
        titleCommand: command.tool,
        description: `${command.source}.${command.tool}`,
        subtitle: `${command.source}.${command.tool}`,
    };
}
