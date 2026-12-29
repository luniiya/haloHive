import {
    CHAT_WORKSPACE_DEFAULT_SLUG,
    CHAT_WORKSPACE_MAX_FILES,
    CHAT_WORKSPACE_MAX_TOTAL_BYTES,
    CHAT_WORKSPACE_MAX_WORKSPACES,
    chatWorkspaceContentHash,
    chatWorkspaceContentProblem,
    chatWorkspacePathProblem,
    chatWorkspaceRevision,
    chatWorkspaceSeedFiles,
    chatWorkspaceSlugFromName,
    isChatWorkspaceSlug,
    type ChatWorkspaceFile,
    type ChatWorkspaceFileWrite,
    type ChatWorkspaceSummary,
} from "@halohive/protocol";

import { db } from "@/storage/db";
import { inTx, type Tx } from "@/storage/inTx";
import { isPrismaErrorCode } from "@/storage/prisma";
import { CHAT_WORKSPACE_KV_PREFIX } from "@/app/kv/reservedAccountScopedKvRow";

/**
 * Chat workspaces live in the account's KV rows (no migration): one meta row per workspace and one row per file,
 * under a reserved prefix the generic KV API cannot read or write.
 */
const META_PREFIX = `${CHAT_WORKSPACE_KV_PREFIX}meta/`;
const FILE_PREFIX = `${CHAT_WORKSPACE_KV_PREFIX}file/`;
const metaKey = (slug: string) => `${META_PREFIX}${slug}`;
const filePrefix = (slug: string) => `${FILE_PREFIX}${slug}/`;

type Meta = { name: string; createdAt: number; updatedAt: number; revision: string; fileCount: number; bytes: number };
type Row = { key: string; value: Uint8Array | null; updatedAt: Date };
type Client = Pick<Tx, "userKVStore">;

const encode = (s: string) => new TextEncoder().encode(s);
const decode = (b: Uint8Array) => new TextDecoder().decode(b);

function parseMeta(row: Row | null): Meta | null {
    if (!row?.value) return null;
    try {
        const m = JSON.parse(decode(row.value)) as Partial<Meta>;
        if (typeof m.name !== "string" || typeof m.revision !== "string") return null;
        return {
            name: m.name,
            createdAt: Number(m.createdAt) || 0,
            updatedAt: Number(m.updatedAt) || 0,
            revision: m.revision,
            fileCount: Number(m.fileCount) || 0,
            bytes: Number(m.bytes) || 0,
        };
    } catch {
        return null;
    }
}

const summary = (slug: string, m: Meta): ChatWorkspaceSummary => ({ slug, ...m });

function fileOf(slug: string, row: Row): ChatWorkspaceFile | null {
    if (!row.value) return null;
    const content = decode(row.value);
    return {
        path: row.key.slice(filePrefix(slug).length),
        content,
        hash: chatWorkspaceContentHash(content),
        size: row.value.byteLength,
        updatedAt: row.updatedAt.getTime(),
    };
}

async function readFiles(client: Client, accountId: string, slug: string): Promise<ChatWorkspaceFile[]> {
    const rows = await client.userKVStore.findMany({
        where: { accountId, key: { startsWith: filePrefix(slug) } },
        orderBy: { key: "asc" },
        select: { key: true, value: true, updatedAt: true },
    });
    return rows.map((r) => fileOf(slug, r)).filter((f): f is ChatWorkspaceFile => f !== null);
}

async function readMeta(client: Client, accountId: string, slug: string): Promise<Meta | null> {
    const row = await client.userKVStore.findUnique({
        where: { accountId_key: { accountId, key: metaKey(slug) } },
        select: { key: true, value: true, updatedAt: true },
    });
    return parseMeta(row);
}

async function putRow(tx: Client, accountId: string, key: string, value: Uint8Array<ArrayBuffer>) {
    await tx.userKVStore.upsert({
        where: { accountId_key: { accountId, key } },
        create: { accountId, key, value, version: 0 },
        update: { value, version: { increment: 1 } },
    });
}

function metaFor(name: string, createdAt: number, now: number, files: ReadonlyArray<{ path: string; hash: string; size: number }>): Meta {
    return {
        name,
        createdAt,
        updatedAt: now,
        revision: chatWorkspaceRevision(files),
        fileCount: files.length,
        bytes: files.reduce((n, f) => n + f.size, 0),
    };
}

async function createInTx(tx: Tx, accountId: string, slug: string, name: string, now: number): Promise<Meta> {
    const seeds = chatWorkspaceSeedFiles(name).map((f) => ({ ...f, hash: chatWorkspaceContentHash(f.content), size: encode(f.content).byteLength }));
    for (const f of seeds) await putRow(tx, accountId, `${filePrefix(slug)}${f.path}`, encode(f.content));
    const meta = metaFor(name, now, now, seeds);
    await tx.userKVStore.create({ data: { accountId, key: metaKey(slug), value: encode(JSON.stringify(meta)), version: 0 } });
    return meta;
}

/** The default workspace exists for every account; it is created (and seeded) the first time it is needed. */
export async function ensureDefaultChatWorkspace(accountId: string, now = Date.now()): Promise<void> {
    if (await readMeta(db, accountId, CHAT_WORKSPACE_DEFAULT_SLUG)) return;
    try {
        await inTx(async (tx) => {
            if (await readMeta(tx, accountId, CHAT_WORKSPACE_DEFAULT_SLUG)) return;
            await createInTx(tx, accountId, CHAT_WORKSPACE_DEFAULT_SLUG, "Default", now);
        });
    } catch (error) {
        // Two first requests at once: the other one created it.
        if (!isPrismaErrorCode(error, "P2002")) throw error;
    }
}

export async function listChatWorkspaces(accountId: string): Promise<ChatWorkspaceSummary[]> {
    await ensureDefaultChatWorkspace(accountId);
    const rows = await db.userKVStore.findMany({
        where: { accountId, key: { startsWith: META_PREFIX } },
        select: { key: true, value: true, updatedAt: true },
    });
    const list = rows
        .map((r) => {
            const meta = parseMeta(r);
            return meta ? summary(r.key.slice(META_PREFIX.length), meta) : null;
        })
        .filter((w): w is ChatWorkspaceSummary => w !== null);
    return list.sort((a, b) =>
        a.slug === CHAT_WORKSPACE_DEFAULT_SLUG ? -1 : b.slug === CHAT_WORKSPACE_DEFAULT_SLUG ? 1 : a.name.localeCompare(b.name),
    );
}

export type CreateChatWorkspaceResult =
    | { status: "created"; workspace: ChatWorkspaceSummary }
    | { status: "exists" | "invalid-slug" | "limit" };

export async function createChatWorkspace(
    accountId: string,
    input: { name: string; slug?: string },
    now = Date.now(),
): Promise<CreateChatWorkspaceResult> {
    const name = input.name.trim();
    const slug = input.slug ?? chatWorkspaceSlugFromName(name);
    if (!slug || !isChatWorkspaceSlug(slug)) return { status: "invalid-slug" };
    await ensureDefaultChatWorkspace(accountId, now);
    try {
        return await inTx(async (tx) => {
            if (await readMeta(tx, accountId, slug)) return { status: "exists" as const };
            const count = await tx.userKVStore.count({ where: { accountId, key: { startsWith: META_PREFIX } } });
            if (count >= CHAT_WORKSPACE_MAX_WORKSPACES) return { status: "limit" as const };
            const meta = await createInTx(tx, accountId, slug, name, now);
            return { status: "created" as const, workspace: summary(slug, meta) };
        });
    } catch (error) {
        if (isPrismaErrorCode(error, "P2002")) return { status: "exists" };
        throw error;
    }
}

export async function getChatWorkspaceFiles(
    accountId: string,
    slug: string,
): Promise<{ workspace: ChatWorkspaceSummary; files: ChatWorkspaceFile[] } | null> {
    if (!isChatWorkspaceSlug(slug)) return null;
    if (slug === CHAT_WORKSPACE_DEFAULT_SLUG) await ensureDefaultChatWorkspace(accountId);
    const meta = await readMeta(db, accountId, slug);
    if (!meta) return null;
    return { workspace: summary(slug, meta), files: await readFiles(db, accountId, slug) };
}

export type WriteChatWorkspaceResult =
    | { status: "ok"; workspace: ChatWorkspaceSummary; files: Array<{ path: string; hash: string | null; updatedAt: number }> }
    | { status: "conflict"; conflicts: Array<{ path: string; hash: string | null }> }
    | { status: "not-found" }
    | { status: "invalid"; path: string; problem: string };

/**
 * Applies a batch of file writes all-or-nothing. A write with a `baseHash` only lands when the file still has that
 * hash (null: does not exist yet); otherwise the whole batch is refused and the current hashes come back.
 */
export async function writeChatWorkspaceFiles(
    accountId: string,
    slug: string,
    writes: readonly ChatWorkspaceFileWrite[],
    now = Date.now(),
): Promise<WriteChatWorkspaceResult> {
    if (!isChatWorkspaceSlug(slug)) return { status: "not-found" };
    const seen = new Set<string>();
    for (const w of writes) {
        const problem = chatWorkspacePathProblem(w.path) ?? (seen.has(w.path) ? "duplicate" : null);
        if (problem) return { status: "invalid", path: w.path, problem };
        seen.add(w.path);
    }
    if (slug === CHAT_WORKSPACE_DEFAULT_SLUG) await ensureDefaultChatWorkspace(accountId, now);

    return await inTx(async (tx): Promise<WriteChatWorkspaceResult> => {
        const meta = await readMeta(tx, accountId, slug);
        if (!meta) return { status: "not-found" };
        const current = new Map((await readFiles(tx, accountId, slug)).map((f) => [f.path, f]));

        const conflicts = writes
            .filter((w) => w.baseHash !== undefined && !w.append && (current.get(w.path)?.hash ?? null) !== w.baseHash)
            .map((w) => ({ path: w.path, hash: current.get(w.path)?.hash ?? null }));
        if (conflicts.length > 0) return { status: "conflict", conflicts };

        const next = new Map([...current].map(([p, f]) => [p, { path: p, hash: f.hash, size: f.size }]));
        const changed: Array<{ path: string; content: string | null }> = [];
        for (const w of writes) {
            const before = current.get(w.path)?.content ?? null;
            const content = w.content === null ? null : w.append && before !== null ? before + w.content : w.content;
            if (content !== null) {
                const problem = chatWorkspaceContentProblem(content);
                if (problem) return { status: "invalid", path: w.path, problem };
            }
            if (content === before) continue;
            changed.push({ path: w.path, content });
            if (content === null) next.delete(w.path);
            else next.set(w.path, { path: w.path, hash: chatWorkspaceContentHash(content), size: encode(content).byteLength });
        }

        const files = [...next.values()];
        if (files.length > CHAT_WORKSPACE_MAX_FILES) return { status: "invalid", path: writes[0]!.path, problem: "too-many-files" };
        const bytes = files.reduce((n, f) => n + f.size, 0);
        if (bytes > CHAT_WORKSPACE_MAX_TOTAL_BYTES && bytes > meta.bytes) {
            return { status: "invalid", path: writes[0]!.path, problem: "workspace-too-large" };
        }

        for (const c of changed) {
            const key = `${filePrefix(slug)}${c.path}`;
            if (c.content === null) await tx.userKVStore.deleteMany({ where: { accountId, key } });
            else await putRow(tx, accountId, key, encode(c.content));
        }
        const nextMeta = changed.length > 0 ? metaFor(meta.name, meta.createdAt, now, files) : meta;
        if (changed.length > 0) await putRow(tx, accountId, metaKey(slug), encode(JSON.stringify(nextMeta)));

        return {
            status: "ok",
            workspace: summary(slug, nextMeta),
            files: writes.map((w) => ({
                path: w.path,
                hash: next.get(w.path)?.hash ?? null,
                updatedAt: changed.some((c) => c.path === w.path) ? now : (current.get(w.path)?.updatedAt ?? now),
            })),
        };
    });
}

export async function deleteChatWorkspace(accountId: string, slug: string): Promise<"deleted" | "not-found" | "protected"> {
    if (slug === CHAT_WORKSPACE_DEFAULT_SLUG) return "protected";
    if (!isChatWorkspaceSlug(slug)) return "not-found";
    return await inTx(async (tx) => {
        if (!(await readMeta(tx, accountId, slug))) return "not-found" as const;
        await tx.userKVStore.deleteMany({ where: { accountId, key: { startsWith: filePrefix(slug) } } });
        await tx.userKVStore.deleteMany({ where: { accountId, key: metaKey(slug) } });
        return "deleted" as const;
    });
}
