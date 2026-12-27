import { Client } from '@modelcontextprotocol/sdk/client/index.js';

import type { McpServerConfig } from '@/agent';
import { createCustomMcpClientTransport } from './createCustomMcpClientTransport';

export type ResolvedCustomHaloHiveTool = Readonly<{
  source: string;
  name: string;
  description?: string;
  inputSchema?: unknown;
}>;

export type ResolvedCustomHaloHiveToolWarning = Readonly<{
  source: string;
  error: string;
}>;

async function listServerTools(serverName: string, config: McpServerConfig, baseEnv: NodeJS.ProcessEnv): Promise<ResolvedCustomHaloHiveTool[]> {
  const transport = createCustomMcpClientTransport(config, baseEnv);
  const client = new Client({ name: 'halohive-tools-list', version: '1.0.0' }, { capabilities: {} });

  try {
    await client.connect(transport);
    const listed = await client.listTools();
    const tools = Array.isArray((listed as any)?.tools) ? (listed as any).tools : [];
    return tools
      .filter((tool: any) => typeof tool?.name === 'string')
      .map((tool: any) => ({
        source: serverName,
        name: tool.name,
        ...(typeof tool.description === 'string' ? { description: tool.description } : {}),
        ...(tool.inputSchema ? { inputSchema: tool.inputSchema } : {}),
      }));
  } finally {
    await client.close().catch(() => {});
  }
}

export async function listResolvedCustomHaloHiveTools(params: Readonly<{
  mcpServers: Record<string, McpServerConfig>;
  processEnv?: NodeJS.ProcessEnv;
}>): Promise<Readonly<{
  tools: ReadonlyArray<ResolvedCustomHaloHiveTool>;
  warnings: ReadonlyArray<ResolvedCustomHaloHiveToolWarning>;
}>> {
  const tools: ResolvedCustomHaloHiveTool[] = [];
  const warnings: ResolvedCustomHaloHiveToolWarning[] = [];
  for (const [serverName, config] of Object.entries(params.mcpServers)) {
    if (serverName === 'halohive') continue;
    try {
      tools.push(...await listServerTools(serverName, config, params.processEnv ?? process.env));
    } catch (error) {
      warnings.push({
        source: serverName,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
  return { tools, warnings };
}
