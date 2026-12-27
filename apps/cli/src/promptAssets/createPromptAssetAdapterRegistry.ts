import type { PromptAssetAdapter } from './types';
import { createAgentsSkillPromptAssetAdapter } from './adapters/agentsSkill/createAgentsSkillPromptAssetAdapter';
import { createClaudeSkillPromptAssetAdapter } from '@/backends/claude/promptAssets/createClaudeSkillPromptAssetAdapter';
import { createClaudeCommandPromptAssetAdapter } from '@/backends/claude/promptAssets/createClaudeCommandPromptAssetAdapter';
import { createGeminiSkillPromptAssetAdapter } from '@/backends/gemini/promptAssets/createGeminiSkillPromptAssetAdapter';
import { createCopilotSkillPromptAssetAdapter } from '@/backends/copilot/promptAssets/createCopilotSkillPromptAssetAdapter';
import { createOpenCodeCommandPromptAssetAdapter } from '@/backends/opencode/promptAssets/createOpenCodeCommandPromptAssetAdapter';
import { createOpenCodeSkillPromptAssetAdapter } from '@/backends/opencode/promptAssets/createOpenCodeSkillPromptAssetAdapter';

export function createPromptAssetAdapterRegistry(params?: Readonly<{
  homedir?: () => string;
  halohiveHomeDir?: () => string;
}>): Map<string, PromptAssetAdapter> {
  const adapters = [
    createAgentsSkillPromptAssetAdapter({
      homedir: params?.homedir,
      halohiveHomeDir: params?.halohiveHomeDir,
    }),
    createClaudeSkillPromptAssetAdapter({
      homedir: params?.homedir,
      halohiveHomeDir: params?.halohiveHomeDir,
    }),
    createClaudeCommandPromptAssetAdapter({
      homedir: params?.homedir,
    }),
    createGeminiSkillPromptAssetAdapter({
      homedir: params?.homedir,
      halohiveHomeDir: params?.halohiveHomeDir,
    }),
    createCopilotSkillPromptAssetAdapter({
      homedir: params?.homedir,
      halohiveHomeDir: params?.halohiveHomeDir,
    }),
    createOpenCodeCommandPromptAssetAdapter({
      homedir: params?.homedir,
    }),
    createOpenCodeSkillPromptAssetAdapter({
      homedir: params?.homedir,
      halohiveHomeDir: params?.halohiveHomeDir,
    }),
  ];

  return new Map(adapters.map((adapter) => [adapter.descriptor.id, adapter] as const));
}
