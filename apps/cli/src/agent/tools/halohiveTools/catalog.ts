import { listActionSpecs } from '@halohive/protocol';

import type { HaloHiveBuiltInToolDefinition } from './types';
import {
  actionExecuteToolInputSchema,
  changeTitleToolInputSchema,
  reportBugToolInputSchema,
} from './manualToolContracts';

function buildActionBackedTools(): readonly HaloHiveBuiltInToolDefinition[] {
  const tools: HaloHiveBuiltInToolDefinition[] = [];

  for (const spec of listActionSpecs()) {
    const name = String(spec.bindings?.mcpToolName ?? '').trim();
    if (!name) continue;

    tools.push({
      name,
      title: spec.title,
      description: spec.description ?? spec.title,
      inputSchema: spec.inputSchema,
      annotations: {
        ...(spec.sideEffectClass === 'read' ? { readOnlyHint: true } : {}),
        destructiveHint: spec.safety === 'danger',
      },
    });
  }

  return Object.freeze(tools);
}

const MANUAL_TOOLS: readonly HaloHiveBuiltInToolDefinition[] = Object.freeze([
  {
    name: 'change_title',
    title: 'Change Chat Title',
    description: 'Change the title of the current chat session',
    inputSchema: changeTitleToolInputSchema,
  },
  {
    name: 'report_bug',
    title: 'Report a haloHive Bug',
    description: 'Add a bug in haloHive itself (the app, server or hh CLI you are running under) to the owner\'s bug list. Not for bugs in the project you are working on. Give a short title, and in the description what happened, what you expected and how to reproduce it. No secrets.',
    inputSchema: reportBugToolInputSchema,
  },
  {
    name: 'action_execute',
    title: 'Execute Action',
    description: 'Execute a haloHive action by action id with structured input',
    inputSchema: actionExecuteToolInputSchema,
  },
]);

function dedupeToolsByName(
  tools: readonly HaloHiveBuiltInToolDefinition[],
): readonly HaloHiveBuiltInToolDefinition[] {
  const deduped = new Map<string, HaloHiveBuiltInToolDefinition>();
  for (const tool of tools) {
    deduped.set(tool.name, tool);
  }
  return Object.freeze([...deduped.values()]);
}

export const HALOHIVE_BUILT_IN_TOOLS: readonly HaloHiveBuiltInToolDefinition[] = dedupeToolsByName([
  ...MANUAL_TOOLS,
  ...buildActionBackedTools(),
] as const);

export const HALOHIVE_BUILT_IN_TOOL_NAMES = Object.freeze(HALOHIVE_BUILT_IN_TOOLS.map((tool) => tool.name));
