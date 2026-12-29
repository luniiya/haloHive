import { sha256 } from '@noble/hashes/sha2';
import { bytesToHex } from '@noble/hashes/utils';
import { z } from 'zod';

/**
 * Chat workspaces: named sets of instruction and memory files (`AGENTS.md`, `CLAUDE.md`, `memory/**`) shared by
 * every chat in the workspace and synced between machines through the server. The server and the CLI both
 * validate with the rules below, so a path accepted by one is accepted by the other.
 */

export const CHAT_WORKSPACE_DEFAULT_SLUG = 'default';
export const CHAT_WORKSPACE_MAX_FILE_BYTES = 512 * 1024;
export const CHAT_WORKSPACE_MAX_PATH_BYTES = 128;
export const CHAT_WORKSPACE_MAX_FILES = 1000;
export const CHAT_WORKSPACE_MAX_TOTAL_BYTES = 16 * 1024 * 1024;
export const CHAT_WORKSPACE_MAX_WORKSPACES = 50;
export const CHAT_WORKSPACE_MAX_NAME_LENGTH = 60;
export const CHAT_WORKSPACE_MAX_WRITES_PER_REQUEST = 200;

const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?$/;

/** Lowercase letters, digits and inner dashes, 1 to 32 characters. Never starts with `_` (local mirrors live there). */
export const isChatWorkspaceSlug = (slug: string): boolean => SLUG_RE.test(slug);

/** A slug for a display name (`Hair & beauty` -> `hair-beauty`), or null when nothing usable is left. */
export function chatWorkspaceSlugFromName(name: string): string | null {
    const slug = name
        .normalize('NFKD')
        .replace(/[̀-ͯ]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .slice(0, 32)
        .replace(/^-+|-+$/g, '');
    return isChatWorkspaceSlug(slug) ? slug : null;
}

export type ChatWorkspacePathProblem =
    | 'empty'
    | 'too-long'
    | 'absolute'
    | 'backslash'
    | 'control-character'
    | 'bad-segment'
    | 'not-allowed';

const utf8Length = (s: string) => new TextEncoder().encode(s).length;
// eslint-disable-next-line no-control-regex
const CONTROL_RE = /[\u0000-\u001f\u007f]/;
const LONE_SURROGATE_RE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;

/**
 * Why a workspace file path is refused, or null when it is fine. Allowed: `AGENTS.md`, `CLAUDE.md` and Markdown files
 * under `memory/`. Relative, forward slashes only, no `.`/`..`/hidden segments.
 */
export function chatWorkspacePathProblem(path: string): ChatWorkspacePathProblem | null {
    if (!path) return 'empty';
    if (utf8Length(path) > CHAT_WORKSPACE_MAX_PATH_BYTES) return 'too-long';
    if (path.includes('\\')) return 'backslash';
    if (path.startsWith('/') || /^[A-Za-z]:/.test(path) || path.startsWith('~')) return 'absolute';
    if (CONTROL_RE.test(path) || LONE_SURROGATE_RE.test(path)) return 'control-character';
    const segments = path.split('/');
    if (segments.some((s) => s === '' || s.startsWith('.') || s !== s.trim())) return 'bad-segment';
    if (path === 'AGENTS.md' || path === 'CLAUDE.md') return null;
    if (segments.length >= 2 && segments[0] === 'memory' && path.endsWith('.md')) return null;
    return 'not-allowed';
}

export const isChatWorkspacePath = (path: string): boolean => chatWorkspacePathProblem(path) === null;

export type ChatWorkspaceContentProblem = 'too-large' | 'not-utf8' | 'binary';

/** Why file content is refused, or null. Text only (no NUL, no lone surrogates), at most 512 KB of UTF-8. */
export function chatWorkspaceContentProblem(content: string): ChatWorkspaceContentProblem | null {
    if (LONE_SURROGATE_RE.test(content)) return 'not-utf8';
    if (content.includes('\u0000')) return 'binary';
    if (utf8Length(content) > CHAT_WORKSPACE_MAX_FILE_BYTES) return 'too-large';
    return null;
}

/** SHA-256 of the UTF-8 content, hex. */
export const chatWorkspaceContentHash = (content: string): string => bytesToHex(sha256(new TextEncoder().encode(content)));

/** One hash for the whole workspace: changes whenever any file is added, removed or edited. */
export function chatWorkspaceRevision(files: ReadonlyArray<Readonly<{ path: string; hash: string }>>): string {
    const lines = [...files].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0)).map((f) => `${f.path}\u0000${f.hash}\n`);
    return chatWorkspaceContentHash(lines.join(''));
}

export const CHAT_WORKSPACE_MEMORY_PROTOCOL = `## Persistent Memory Protocol

Your working directory is not just a workspace: it is your long-term memory.
Everything you learn must survive context compaction and session restarts by
living on disk, not in the conversation.

### Layout

- \`memory/INDEX.md\`: one line per note: \`- [title](file.md) - one-line hook\`
- \`memory/<topic>/<slug>.md\`: one atomic note per file. kebab-case filenames.
  Use subdirs to group by domain once a topic has 3+ notes (e.g. \`memory/user/\`,
  \`memory/project-x/\`, \`memory/reference/\`).

### Note format

Every note starts with frontmatter:

\`\`\`markdown
---
name: <slug>
description: <one line, used to judge relevance without opening the file>
type: fact | decision | project | reference
---
\`\`\`

Body: the fact itself, dated. Cross-link related notes with \`[[slug]]\`.

### The two hard rules

1. **Search before you answer.** If you're not certain, check \`INDEX.md\`
   first, then read the matching note(s), before answering. Don't guess or
   re-derive something that's already written down. Only fall back to an
   external source (web, filesystem, asking the user) if the workspace has
   nothing.
2. **Write immediately after you learn.** The moment new info surfaces
   (user states a fact, you figure something out, an external lookup
   resolves something), write or update the note *right then*, not
   "later." If it isn't on disk, it doesn't count as known.

### Non-negotiables

- **Date every fact.** \`*(as of YYYY-MM-DD)*\` on every claim that could go
  stale. No exceptions.
- **Never overwrite, always append.** If something changes, add the new
  fact below the old one with its own date. Don't delete or edit the old
  line. History must stay reconstructable.
- **Keep notes atomic and small.** One fact/decision per file. If a note is
  covering two unrelated things, split it.
- **Keep INDEX.md in sync.** Every new note gets a line the same turn it's
  created. INDEX.md is what gets skimmed each session: it must always be
  a true map of what's in \`memory/\`.
`;

/** The files a new workspace starts with. */
export function chatWorkspaceSeedFiles(name: string): Array<{ path: string; content: string }> {
    const agents = `# ${name}

This is a casual chat, not a coding session. Talk naturally and keep answers as short as the question allows.

Every chat in this workspace shares the same \`memory/\` folder, and it is synced to every machine. What you
write there is what the next chat (here or on another machine) knows.

${CHAT_WORKSPACE_MEMORY_PROTOCOL}`;
    return [
        { path: 'AGENTS.md', content: agents },
        { path: 'CLAUDE.md', content: '@AGENTS.md\n' },
        { path: 'memory/INDEX.md', content: '# Memory index\n\n' },
    ];
}

const pathSchema = z.string().refine(isChatWorkspacePath, { message: 'invalid path' });

export const ChatWorkspaceSummarySchema = z.object({
    slug: z.string(),
    name: z.string(),
    createdAt: z.number(),
    updatedAt: z.number(),
    revision: z.string(),
    fileCount: z.number(),
    bytes: z.number(),
});
export type ChatWorkspaceSummary = z.infer<typeof ChatWorkspaceSummarySchema>;

export const ChatWorkspaceFileSchema = z.object({
    path: z.string(),
    content: z.string(),
    hash: z.string(),
    size: z.number(),
    updatedAt: z.number(),
});
export type ChatWorkspaceFile = z.infer<typeof ChatWorkspaceFileSchema>;

export const ChatWorkspaceListResponseSchema = z.object({ workspaces: z.array(ChatWorkspaceSummarySchema) });
export type ChatWorkspaceListResponse = z.infer<typeof ChatWorkspaceListResponseSchema>;

export const ChatWorkspaceCreateRequestSchema = z.object({
    name: z.string().trim().min(1).max(CHAT_WORKSPACE_MAX_NAME_LENGTH),
    slug: z.string().refine(isChatWorkspaceSlug, { message: 'invalid slug' }).optional(),
});
export type ChatWorkspaceCreateRequest = z.infer<typeof ChatWorkspaceCreateRequestSchema>;

export const ChatWorkspaceFilesResponseSchema = z.object({
    workspace: ChatWorkspaceSummarySchema,
    files: z.array(ChatWorkspaceFileSchema),
});
export type ChatWorkspaceFilesResponse = z.infer<typeof ChatWorkspaceFilesResponseSchema>;

/**
 * One file change. `content: null` deletes. `baseHash` guards the write: a hash means "only if the file is still
 * this", null means "only if it does not exist", leaving it out means last write wins. `append` adds the content to
 * the end of the current file and never conflicts.
 */
export const ChatWorkspaceFileWriteSchema = z.object({
    path: pathSchema,
    content: z.string().nullable(),
    baseHash: z.string().nullable().optional(),
    append: z.boolean().optional(),
});
export type ChatWorkspaceFileWrite = z.infer<typeof ChatWorkspaceFileWriteSchema>;

export const ChatWorkspacePutRequestSchema = z.object({
    files: z.array(ChatWorkspaceFileWriteSchema).min(1).max(CHAT_WORKSPACE_MAX_WRITES_PER_REQUEST),
});
export type ChatWorkspacePutRequest = z.infer<typeof ChatWorkspacePutRequestSchema>;

export const ChatWorkspacePutResponseSchema = z.object({
    workspace: ChatWorkspaceSummarySchema,
    files: z.array(z.object({ path: z.string(), hash: z.string().nullable(), updatedAt: z.number() })),
});
export type ChatWorkspacePutResponse = z.infer<typeof ChatWorkspacePutResponseSchema>;

export const ChatWorkspaceConflictResponseSchema = z.object({
    error: z.literal('conflict'),
    conflicts: z.array(z.object({ path: z.string(), hash: z.string().nullable() })),
});
export type ChatWorkspaceConflictResponse = z.infer<typeof ChatWorkspaceConflictResponseSchema>;
