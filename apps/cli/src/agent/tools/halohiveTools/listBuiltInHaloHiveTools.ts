import { HALOHIVE_BUILT_IN_TOOLS } from './catalog';
import { filterBuiltInToolsForSurface } from './actionToolCatalog';
import { isActionEnabledByEnv, readActionsSettingsFromEnv } from '@/settings/actionsSettings';
import type { ActionId, ActionsSettingsV1 } from '@halohive/protocol';

export type BuiltInHaloHiveToolsSurface = 'mcp' | 'cli' | 'session_agent';

export function listBuiltInHaloHiveTools(params?: Readonly<{
  surface?: BuiltInHaloHiveToolsSurface;
  isActionEnabled?: (id: ActionId) => boolean;
  actionsSettings?: ActionsSettingsV1 | null;
  requiredDirectActionIds?: readonly ActionId[];
}>) {
  const surface = params?.surface ?? 'session_agent';
  const actionsSettings = params?.actionsSettings ?? readActionsSettingsFromEnv();
  const isActionEnabled = params?.isActionEnabled ?? ((id: ActionId) => isActionEnabledByEnv(id, { surface }));
  return [
    ...filterBuiltInToolsForSurface(
      HALOHIVE_BUILT_IN_TOOLS,
      {
        surface,
        isActionEnabled,
        actionsSettings,
        requiredDirectActionIds: params?.requiredDirectActionIds,
      },
    ),
  ];
}
