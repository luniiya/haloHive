import type { PromptBlockV1 } from '@halohive/protocol';
import { isSessionHaloHiveToolsEnabled, resolveCodingPromptSessionTitleInstructionModeV1 } from '@halohive/protocol';

import { buildHaloHiveToolsPromptAppendix } from '@/agent/tools/halohiveTools/runtime/buildHaloHiveToolsPromptAppendix';

export function resolveCodingToolDeliveryBlocks(args: Readonly<{
  delivery: 'native_mcp' | 'shell_bridge' | 'unsupported';
  sessionId: string;
  directory: string;
  memoryRecallGuidance?: Readonly<{
    enabled?: boolean;
    machineId?: string | null;
  }>;
  settings?: Record<string, unknown> | null | undefined;
  sessionMetadata?: unknown;
}>): PromptBlockV1[] {
  if (args.delivery !== 'shell_bridge' || !isSessionHaloHiveToolsEnabled(args.sessionMetadata)) return [];

  return [
    {
      id: 'tool_delivery.shell_bridge.halohive_tools',
      scope: 'tool_delivery',
      text: buildHaloHiveToolsPromptAppendix({
        sessionId: args.sessionId,
        directory: args.directory,
        sessionTitleUpdatesMode: resolveCodingPromptSessionTitleInstructionModeV1(args.settings, args.sessionMetadata),
        memoryRecallGuidance: args.memoryRecallGuidance,
      }),
    },
  ];
}
