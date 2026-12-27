import { expandHomeDirPath } from '@/utils/path/expandHomeDirPath';

export function resolveClaudeConfigDirOverride(env: NodeJS.ProcessEnv): string | null {
  const explicit = expandHomeDirPath(typeof env.CLAUDE_CONFIG_DIR === 'string' ? env.CLAUDE_CONFIG_DIR.trim() : '', env);
  if (explicit.length > 0) return explicit;
  const halohiveOverride =
    expandHomeDirPath(typeof env.HALOHIVE_CLAUDE_CONFIG_DIR === 'string' ? env.HALOHIVE_CLAUDE_CONFIG_DIR.trim() : '', env);
  return halohiveOverride.length > 0 ? halohiveOverride : null;
}
