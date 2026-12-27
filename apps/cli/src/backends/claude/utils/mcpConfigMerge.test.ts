import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { tryMergeUserMcpConfigArgsIntoHaloHiveMcp } from './mcpConfigMerge';

const hwl = { type: 'http', url: 'http://hwl:9377/mcp' };
const halohive = { type: 'http', url: 'http://127.0.0.1:1/mcp' };

describe('tryMergeUserMcpConfigArgsIntoHaloHiveMcp', () => {
  let dir: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'mcp-merge-'));
  });
  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it('merges inline JSON', () => {
    const result = tryMergeUserMcpConfigArgsIntoHaloHiveMcp({
      baseMcpServers: { halohive },
      claudeArgs: ['--mcp-config', JSON.stringify({ mcpServers: { hwl } }), '--verbose'],
    });
    expect(result?.mergedMcpServers).toEqual({ hwl, halohive });
    expect(result?.filteredClaudeArgs).toEqual(['--verbose']);
  });

  it('reads a config file path, relative to cwd, like Claude Code', () => {
    writeFileSync(join(dir, 'mcp.json'), JSON.stringify({ mcpServers: { hwl } }));
    const result = tryMergeUserMcpConfigArgsIntoHaloHiveMcp({
      baseMcpServers: { halohive },
      claudeArgs: ['--mcp-config', 'mcp.json'],
      cwd: dir,
    });
    expect(result?.mergedMcpServers).toEqual({ hwl, halohive });
    expect(result?.filteredClaudeArgs).toEqual([]);
  });

  it('takes several configs after one flag', () => {
    const other = { type: 'http', url: 'http://other/mcp' };
    writeFileSync(join(dir, 'a.json'), JSON.stringify({ mcpServers: { hwl } }));
    const result = tryMergeUserMcpConfigArgsIntoHaloHiveMcp({
      baseMcpServers: {},
      claudeArgs: ['--mcp-config', join(dir, 'a.json'), JSON.stringify({ mcpServers: { other } })],
    });
    expect(result?.mergedMcpServers).toEqual({ hwl, other });
  });

  it('fails on a missing file or a config without mcpServers', () => {
    expect(tryMergeUserMcpConfigArgsIntoHaloHiveMcp({
      baseMcpServers: {},
      claudeArgs: ['--mcp-config', join(dir, 'missing.json')],
    })).toBeNull();
    expect(tryMergeUserMcpConfigArgsIntoHaloHiveMcp({
      baseMcpServers: {},
      claudeArgs: ['--mcp-config', '{"servers":{}}'],
    })).toBeNull();
  });

  it('lets the haloHive server win a name collision', () => {
    const result = tryMergeUserMcpConfigArgsIntoHaloHiveMcp({
      baseMcpServers: { halohive },
      claudeArgs: ['--mcp-config', JSON.stringify({ mcpServers: { halohive: hwl } })],
    });
    expect(result?.mergedMcpServers).toEqual({ halohive });
  });
});
