import type { ActionId } from '@halohive/protocol';
import { isActionSpecSurfacedOn, listActionSpecs, serializeActionSpec } from '@halohive/protocol';

export const HALOHIVE_MCP_ACTION_SPECS_RESOURCE_URI = 'halohive://action-specs/catalog';

type ResourceRegistrar = Readonly<{
  registerResource: (
    name: string,
    uri: string,
    config: Readonly<{
      title: string;
      description: string;
      mimeType: string;
    }>,
    readCallback: () => Promise<{
      contents: Array<{
        uri: string;
        mimeType: string;
        text: string;
      }>;
    }>,
  ) => void;
}>;

export function registerHaloHiveMcpResources(
  server: ResourceRegistrar,
  opts?: Readonly<{
    surface?: Parameters<typeof isActionSpecSurfacedOn>[1];
    isActionEnabled?: (id: ActionId) => boolean;
  }>,
): void {
  const isActionEnabled = opts?.isActionEnabled ?? ((_id: ActionId) => true);
  const surface = opts?.surface ?? 'session_agent';

  server.registerResource(
    'halohive_action_specs',
    HALOHIVE_MCP_ACTION_SPECS_RESOURCE_URI,
    {
      title: 'haloHive Action Specs',
      description: 'JSON catalog of enabled haloHive action specs available through the haloHive MCP surface.',
      mimeType: 'application/json',
    },
    async () => ({
      contents: [
        {
          uri: HALOHIVE_MCP_ACTION_SPECS_RESOURCE_URI,
          mimeType: 'application/json',
          text: JSON.stringify({
            actionSpecs: listActionSpecs()
              .filter((spec) => isActionSpecSurfacedOn(spec, surface) && isActionEnabled(spec.id))
              .map(serializeActionSpec),
          }),
        },
      ],
    }),
  );
}
