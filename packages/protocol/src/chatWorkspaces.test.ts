import { describe, expect, it } from 'vitest';

import {
    CHAT_WORKSPACE_MAX_FILE_BYTES,
    chatWorkspaceContentHash,
    chatWorkspaceContentProblem,
    chatWorkspacePathProblem,
    chatWorkspaceRevision,
    chatWorkspaceSeedFiles,
    chatWorkspaceSlugFromName,
    isChatWorkspaceSlug,
} from './chatWorkspaces';

describe('chat workspace slugs', () => {
    it('accepts short lowercase slugs only', () => {
        for (const ok of ['default', 'school', 'a', 'hair-2']) expect(isChatWorkspaceSlug(ok)).toBe(true);
        for (const bad of ['', '_workspaces', '-a', 'a-', 'Big', 'a/b', '..', 'x'.repeat(33)]) expect(isChatWorkspaceSlug(bad)).toBe(false);
    });

    it('derives slugs from names', () => {
        expect(chatWorkspaceSlugFromName('Hair & Beauty')).toBe('hair-beauty');
        expect(chatWorkspaceSlugFromName('École')).toBe('ecole');
        expect(chatWorkspaceSlugFromName('  ???  ')).toBeNull();
        expect(chatWorkspaceSlugFromName('x'.repeat(40))).toBe('x'.repeat(32));
    });
});

describe('chatWorkspacePathProblem', () => {
    it('allows the instruction files and Markdown notes under memory/', () => {
        for (const ok of ['AGENTS.md', 'CLAUDE.md', 'memory/INDEX.md', 'memory/user/likes-tea.md']) {
            expect(chatWorkspacePathProblem(ok)).toBeNull();
        }
    });

    it('refuses traversal, absolute, hidden and other paths', () => {
        expect(chatWorkspacePathProblem('')).toBe('empty');
        expect(chatWorkspacePathProblem('memory/../AGENTS.md')).toBe('bad-segment');
        expect(chatWorkspacePathProblem('memory/./a.md')).toBe('bad-segment');
        expect(chatWorkspacePathProblem('memory//a.md')).toBe('bad-segment');
        expect(chatWorkspacePathProblem('memory/.git/a.md')).toBe('bad-segment');
        expect(chatWorkspacePathProblem('/etc/passwd')).toBe('absolute');
        expect(chatWorkspacePathProblem('C:/x/memory/a.md')).toBe('absolute');
        expect(chatWorkspacePathProblem('~/memory/a.md')).toBe('absolute');
        expect(chatWorkspacePathProblem('memory\\a.md')).toBe('backslash');
        expect(chatWorkspacePathProblem('memory/a\u0000.md')).toBe('control-character');
        expect(chatWorkspacePathProblem('memory/a.sh')).toBe('not-allowed');
        expect(chatWorkspacePathProblem('notes.md')).toBe('not-allowed');
        expect(chatWorkspacePathProblem('memory')).toBe('not-allowed');
        expect(chatWorkspacePathProblem(`memory/${'a'.repeat(130)}.md`)).toBe('too-long');
    });
});

describe('chatWorkspaceContentProblem', () => {
    it('takes text up to 512 KB', () => {
        expect(chatWorkspaceContentProblem('héllo 🐝')).toBeNull();
        expect(chatWorkspaceContentProblem('a'.repeat(CHAT_WORKSPACE_MAX_FILE_BYTES))).toBeNull();
        expect(chatWorkspaceContentProblem('a'.repeat(CHAT_WORKSPACE_MAX_FILE_BYTES + 1))).toBe('too-large');
        expect(chatWorkspaceContentProblem('a\u0000b')).toBe('binary');
        expect(chatWorkspaceContentProblem('a\uD800b')).toBe('not-utf8');
    });
});

describe('hashes', () => {
    it('hashes content and whole workspaces independent of order', () => {
        expect(chatWorkspaceContentHash('')).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
        const a = { path: 'AGENTS.md', hash: '1' };
        const b = { path: 'memory/INDEX.md', hash: '2' };
        expect(chatWorkspaceRevision([a, b])).toBe(chatWorkspaceRevision([b, a]));
        expect(chatWorkspaceRevision([a, b])).not.toBe(chatWorkspaceRevision([a, { ...b, hash: '3' }]));
    });
});

it('seeds AGENTS.md with the memory protocol, CLAUDE.md importing it, and an index', () => {
    const files = chatWorkspaceSeedFiles('School');
    expect(files.map((f) => f.path)).toEqual(['AGENTS.md', 'CLAUDE.md', 'memory/INDEX.md']);
    expect(files[0]!.content).toContain('# School');
    expect(files[0]!.content).toContain('## Persistent Memory Protocol');
    expect(files[0]!.content).toContain('Never overwrite, always append');
    expect(files[1]!.content).toBe('@AGENTS.md\n');
    for (const f of files) expect(chatWorkspacePathProblem(f.path)).toBeNull();
});
