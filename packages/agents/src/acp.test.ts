import { describe, expect, it } from 'vitest';

import { getBuiltInAcpConfig, resolveAcpPermissionModeId } from './acp.js';

describe('BUILT_IN_ACP_CONFIG.agy permissionModeMapping', () => {
  const agyModes = [
    { id: 'default' },
    { id: 'accept-edits' },
    { id: 'auto' },
    { id: 'plan' },
  ] as const;

  it('maps haloHive permission modes to Antigravity ACP mode ids', () => {
    const map = getBuiltInAcpConfig('agy')?.permissionModeMapping;
    expect(map).toBeDefined();
    expect(resolveAcpPermissionModeId(map?.default, agyModes)).toBe('default');
    expect(resolveAcpPermissionModeId(map?.acceptEdits, agyModes)).toBe('accept-edits');
    expect(resolveAcpPermissionModeId(map?.['safe-yolo'], agyModes)).toBe('auto');
    expect(resolveAcpPermissionModeId(map?.yolo, agyModes)).toBe('auto');
    expect(resolveAcpPermissionModeId(map?.bypassPermissions, agyModes)).toBe('auto');
    expect(resolveAcpPermissionModeId(map?.plan, agyModes)).toBe('plan');
    expect(resolveAcpPermissionModeId(map?.['read-only'], agyModes)).toBe('default');
  });
});
