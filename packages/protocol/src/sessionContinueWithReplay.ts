import { z } from 'zod';

import { LlmTaskRunnerConfigV1Schema } from './llmTasks/llmTaskRunnerConfigV1.js';
import {
  HaloHiveReplayRecentMessagesCountSchema,
  HaloHiveReplayWireMaxSeedCharsSchema,
} from './replaySeedBudget.js';
import { lazySchema } from './lazySchema.js';

export const HaloHiveReplayStrategySchema = lazySchema(() => z.enum(['recent_messages', 'summary_plus_recent']));
export type HaloHiveReplayStrategy = z.infer<typeof HaloHiveReplayStrategySchema>;

export const HaloHiveReplayDialogItemSchema = lazySchema(() => z
  .object({
    role: z.enum(['User', 'Assistant']),
    createdAt: z.number().finite(),
    text: z.string().min(1).max(50_000),
  })
  .strict());
export type HaloHiveReplayDialogItem = z.infer<typeof HaloHiveReplayDialogItemSchema>;

export const HaloHiveReplaySeedModeSchema = lazySchema(() => z.enum(['draft', 'daemon_initial_prompt']));
export type HaloHiveReplaySeedMode = z.infer<typeof HaloHiveReplaySeedModeSchema>;

export const SessionContinueWithReplayRequestSchema = lazySchema(() => z
  .object({
    previousSessionId: z.string().min(1),
    strategy: HaloHiveReplayStrategySchema.optional(),
    recentMessagesCount: HaloHiveReplayRecentMessagesCountSchema.optional(),
    maxSeedChars: HaloHiveReplayWireMaxSeedCharsSchema.optional(),
    seedMode: HaloHiveReplaySeedModeSchema.optional(),
    summaryRunner: LlmTaskRunnerConfigV1Schema.optional(),
  })
  .strict());
export type SessionContinueWithReplayRequest = z.infer<typeof SessionContinueWithReplayRequestSchema>;

export const SessionContinueWithReplayRpcParamsSchema = lazySchema(() => z
  .object({
    directory: z.string().min(1),
    agent: z.string().min(1),
    approvedNewDirectoryCreation: z.boolean().optional(),
    permissionMode: z.string().optional(),
    permissionModeUpdatedAt: z.number().finite().optional(),
    modelId: z.string().optional(),
    modelUpdatedAt: z.number().finite().optional(),
    replay: SessionContinueWithReplayRequestSchema,
  })
  .strict());
export type SessionContinueWithReplayRpcParams = z.infer<typeof SessionContinueWithReplayRpcParamsSchema>;

export const SessionContinueWithReplayRpcResultSchema = lazySchema(() => z.union([
  z.object({ type: z.literal('success'), sessionId: z.string().min(1) }).passthrough(),
  z.object({ type: z.literal('requestToApproveDirectoryCreation'), directory: z.string().min(1) }).passthrough(),
  z.object({ type: z.literal('error'), errorCode: z.string().min(1), errorMessage: z.string().min(1) }).passthrough(),
]));
export type SessionContinueWithReplayRpcResult = z.infer<typeof SessionContinueWithReplayRpcResultSchema>;
