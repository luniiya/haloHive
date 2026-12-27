import { createHash } from 'node:crypto';

import { HALOHIVE_BUILT_IN_TOOL_NAMES } from '@/agent/tools/halohiveTools/catalog';

import type { McpServerConfig } from '@/agent';
import type { PermissionMode } from '@/api/types';
import {
  buildOpenCodeSessionPermissionRuleset,
  OPENCODE_HALOHIVE_MCP_ALWAYS_ALLOWED_TOOL_SUFFIXES,
  resolveOpenCodeFamilyPermissionConfig,
  type OpenCodePermissionValue,
} from '@/backends/openCodeFamily/permission/openCodeFamilyPermissionPolicy';

const OPEN_CODE_HALOHIVE_SESSION_MCP_PREFIX = 'halohive-session-';
const OPEN_CODE_MCP_NAMESPACE_MAX_LENGTH = 64;
const OPEN_CODE_MODEL_TOOL_NAME_MAX_LENGTH = 64;
// Reserve the complete built-in catalog, including manual tools and tools enabled by session policy.
// OpenCode exposes each tool to the model as `${clientName}_${toolName}`.
const OPEN_CODE_HALOHIVE_MCP_TOOL_NAME_RESERVE = Math.max(
  ...HALOHIVE_BUILT_IN_TOOL_NAMES.map((name) => name.length),
);
const OPEN_CODE_MCP_CLIENT_NAME_MAX_LENGTH = Math.min(
  OPEN_CODE_MCP_NAMESPACE_MAX_LENGTH,
  OPEN_CODE_MODEL_TOOL_NAME_MAX_LENGTH - 1 - OPEN_CODE_HALOHIVE_MCP_TOOL_NAME_RESERVE,
);
// 6 base-36 chars (~2.2e9 values) so the full 16-char `halohive-session` prefix still fits in the client-name budget.
const OPEN_CODE_MCP_NAMESPACE_DIGEST_LENGTH = 6;

function sanitizeOpenCodeMcpClientName(name: string): string {
  return name.replace(/[^a-zA-Z0-9_-]/g, '_');
}

function projectOpenCodeMcpClientName(sessionId: string, originalName: string): string {
  const candidate = sanitizeOpenCodeMcpClientName(
    `${OPEN_CODE_HALOHIVE_SESSION_MCP_PREFIX}${sessionId}--${originalName}`,
  );
  if (candidate.length <= OPEN_CODE_MCP_CLIENT_NAME_MAX_LENGTH) return candidate;

  const hash = createHash('sha256')
    .update(sessionId)
    .update('\0')
    .update(originalName)
    .digest('hex');
  const digest = (parseInt(hash.slice(0, 10), 16) % 36 ** OPEN_CODE_MCP_NAMESPACE_DIGEST_LENGTH)
    .toString(36)
    .padStart(OPEN_CODE_MCP_NAMESPACE_DIGEST_LENGTH, '0');
  // Must keep all of `halohive-session`: the permission rules deny other sessions with `halohive-session-*`.
  const prefixLength = OPEN_CODE_MCP_CLIENT_NAME_MAX_LENGTH - digest.length - 1;
  return `${candidate.slice(0, prefixLength)}-${digest}`;
}

export type OpenCodeSessionMcpRegistration = Readonly<{
  originalName: string;
  projectedName: string;
  config: McpServerConfig;
}>;

export type OpenCodeSessionMcpProjection = Readonly<{
  registrations: readonly OpenCodeSessionMcpRegistration[];
  requiredHaloHiveServerName: string | null;
}>;

export function projectOpenCodeSessionMcpServers(
  halohiveSessionId: string,
  mcpServers: Readonly<Record<string, McpServerConfig>>,
): OpenCodeSessionMcpProjection {
  const sessionId = sanitizeOpenCodeMcpClientName(halohiveSessionId.trim());
  if (!sessionId) throw new Error('OpenCode MCP projection requires a haloHive session id');
  const registrations = Object.entries(mcpServers).flatMap(([rawName, config]) => {
    const originalName = rawName.trim();
    if (!originalName) return [];
    return [{
      originalName,
      projectedName: projectOpenCodeMcpClientName(sessionId, originalName),
      config,
    } satisfies OpenCodeSessionMcpRegistration];
  });
  return Object.freeze({
    registrations: Object.freeze(registrations),
    requiredHaloHiveServerName:
      registrations.find(({ originalName }) => originalName === 'halohive')?.projectedName ?? null,
  });
}

export function buildOpenCodeSessionScopedPermissionRuleset(
  permissionMode: PermissionMode | null | undefined,
  projection: OpenCodeSessionMcpProjection,
): ReadonlyArray<{ permission: string; pattern: string; action: OpenCodePermissionValue }> {
  const baseRules = buildOpenCodeSessionPermissionRuleset(permissionMode);
  const ownNamespaceAction = resolveOpenCodeFamilyPermissionConfig(permissionMode)['*'];
  const ownNamespaceRules = projection.registrations.map(({ projectedName }) => ({
    permission: `${sanitizeOpenCodeMcpClientName(projectedName)}_*`,
    pattern: '*',
    action: ownNamespaceAction,
  }));
  const requiredHaloHiveAlias = projection.requiredHaloHiveServerName
    ? sanitizeOpenCodeMcpClientName(projection.requiredHaloHiveServerName)
    : null;
  const safeHaloHiveRules = requiredHaloHiveAlias
    ? OPENCODE_HALOHIVE_MCP_ALWAYS_ALLOWED_TOOL_SUFFIXES.map((suffix) => ({
        permission: `${requiredHaloHiveAlias}_${suffix}`,
        pattern: '*',
        action: 'allow' as const,
      }))
    : [];
  return Object.freeze([
    ...baseRules,
    { permission: `${OPEN_CODE_HALOHIVE_SESSION_MCP_PREFIX}*`, pattern: '*', action: 'deny' as const },
    ...ownNamespaceRules,
    ...safeHaloHiveRules,
  ]);
}

export function resolveOpenCodeChangeTitleToolNameForMcpClient(mcpClientName: string): string {
  return `${sanitizeOpenCodeMcpClientName(mcpClientName)}_change_title`;
}

export function resolveOpenCodeSessionTitleSetToolNameForMcpClient(mcpClientName: string): string {
  return `${sanitizeOpenCodeMcpClientName(mcpClientName)}_session_title_set`;
}

export function canonicalizeOpenCodeConfiguredMcpToolName(
  rawToolName: string,
  projection: OpenCodeSessionMcpProjection,
): string | null {
  const trimmed = rawToolName.trim();
  if (!trimmed || trimmed.startsWith('mcp__')) return null;

  const matchingRegistration = projection.registrations
    .map((registration) => ({
      registration,
      projectedAlias: sanitizeOpenCodeMcpClientName(registration.projectedName),
    }))
    .filter(({ projectedAlias }) => trimmed.startsWith(`${projectedAlias}_`))
    .sort((left, right) => right.projectedAlias.length - left.projectedAlias.length)[0];
  if (!matchingRegistration) return null;

  const toolSuffix = trimmed.slice(matchingRegistration.projectedAlias.length + 1).trim();
  if (!toolSuffix) return null;

  return `mcp__${sanitizeOpenCodeMcpClientName(matchingRegistration.registration.originalName)}__${toolSuffix}`;
}
