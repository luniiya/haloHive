import { beforeEach, describe, expect, it, vi } from "vitest";
import { CHAT_WORKSPACE_MAX_FILE_BYTES, chatWorkspaceContentHash } from "@halohive/protocol";

import { withAuthenticatedTestApp } from "@/app/api/testkit/sqliteFastify";
import { kvList } from "@/app/kv/kvList";
import { kvMutate } from "@/app/kv/kvMutate";

type Row = { accountId: string; key: string; value: Uint8Array | null; version: number; createdAt: Date; updatedAt: Date };

/** A tiny in-memory UserKVStore that understands the query shapes the workspace store uses. */
const kv = vi.hoisted(() => {
    const rows: Row[] = [];
    const match = (r: Row, where: any) =>
        r.accountId === where.accountId &&
        (typeof where.key === "string" ? r.key === where.key : where.key?.startsWith ? r.key.startsWith(where.key.startsWith) : true) &&
        (where.value?.not === null ? r.value !== null : true);
    const byKey = (w: any) => rows.find((r) => r.accountId === w.accountId_key.accountId && r.key === w.accountId_key.key) ?? null;
    const store = {
        findMany: async ({ where }: any) => rows.filter((r) => match(r, where)).sort((a, b) => (a.key < b.key ? -1 : 1)),
        findUnique: async ({ where }: any) => byKey(where),
        count: async ({ where }: any) => rows.filter((r) => match(r, where)).length,
        create: async ({ data }: any) => {
            if (byKey({ accountId_key: data })) throw Object.assign(new Error("unique"), { code: "P2002" });
            const row = { ...data, createdAt: new Date(), updatedAt: new Date() };
            rows.push(row);
            return row;
        },
        update: async ({ where, data }: any) => Object.assign(byKey(where)!, data, { updatedAt: new Date() }),
        upsert: async ({ where, create, update }: any) => {
            const row = byKey(where);
            if (!row) return store.create({ data: create });
            return Object.assign(row, { value: update.value, version: row.version + 1, updatedAt: new Date() });
        },
        deleteMany: async ({ where }: any) => {
            const keep = rows.filter((r) => !match(r, where));
            const count = rows.length - keep.length;
            rows.splice(0, rows.length, ...keep);
            return { count };
        },
    };
    return { rows, store };
});

vi.mock("@/storage/db", () => ({ db: { userKVStore: kv.store } }));
vi.mock("@/storage/inTx", () => ({ inTx: (fn: any) => fn({ userKVStore: kv.store }), afterTx: () => {} }));

const { chatWorkspaceRoutes } = await import("./chatWorkspaceRoutes");

const headers = { "x-test-user-id": "u1" };
const run = (fn: (app: any) => Promise<void>) => withAuthenticatedTestApp(chatWorkspaceRoutes, fn);
const files = async (app: any, slug: string) => (await app.inject({ url: `/v1/chat-workspaces/${slug}/files`, headers })).json();
const put = (app: any, slug: string, body: unknown) =>
    app.inject({ method: "PUT", url: `/v1/chat-workspaces/${slug}/files`, headers, payload: body });

beforeEach(() => {
    kv.rows.length = 0;
});

describe("chat workspace routes", () => {
    it("needs a signed-in account", () =>
        run(async (app) => {
            expect((await app.inject({ url: "/v1/chat-workspaces" })).statusCode).toBe(401);
            expect((await app.inject({ url: "/v1/chat-workspaces/default/files" })).statusCode).toBe(401);
        }));

    it("seeds the default workspace on first access", () =>
        run(async (app) => {
            const list = (await app.inject({ url: "/v1/chat-workspaces", headers })).json();
            expect(list.workspaces).toHaveLength(1);
            expect(list.workspaces[0]).toMatchObject({ slug: "default", name: "Default", fileCount: 3 });
            const body = await files(app, "default");
            expect(body.files.map((f: any) => f.path)).toEqual(["AGENTS.md", "CLAUDE.md", "memory/INDEX.md"]);
            expect(body.files[0].content).toContain("## Persistent Memory Protocol");
            expect(body.files[1].content).toBe("@AGENTS.md\n");
            expect(body.files[1].hash).toBe(chatWorkspaceContentHash("@AGENTS.md\n"));
            // A second listing does not seed again.
            await app.inject({ url: "/v1/chat-workspaces", headers });
            expect(kv.rows.filter((r) => r.key.includes("/meta/"))).toHaveLength(1);
        }));

    it("creates seeded workspaces, refuses duplicates and keeps them per account", () =>
        run(async (app) => {
            const created = await app.inject({ method: "POST", url: "/v1/chat-workspaces", headers, payload: { name: "Hair & Beauty" } });
            expect(created.statusCode).toBe(201);
            expect(created.json().workspace).toMatchObject({ slug: "hair-beauty", name: "Hair & Beauty", fileCount: 3 });
            expect((await app.inject({ method: "POST", url: "/v1/chat-workspaces", headers, payload: { name: "x", slug: "hair-beauty" } })).statusCode).toBe(409);
            expect((await app.inject({ method: "POST", url: "/v1/chat-workspaces", headers, payload: { name: "x", slug: "_workspaces" } })).statusCode).toBe(400);
            expect((await app.inject({ method: "POST", url: "/v1/chat-workspaces", headers, payload: { name: "???" } })).statusCode).toBe(400);
            const list = (await app.inject({ url: "/v1/chat-workspaces", headers })).json();
            expect(list.workspaces.map((w: any) => w.slug)).toEqual(["default", "hair-beauty"]);
            const other = (await app.inject({ url: "/v1/chat-workspaces", headers: { "x-test-user-id": "u2" } })).json();
            expect(other.workspaces.map((w: any) => w.slug)).toEqual(["default"]);
            expect((await app.inject({ url: "/v1/chat-workspaces/nope/files", headers })).statusCode).toBe(404);
        }));

    it("writes, appends and deletes files and moves the revision", () =>
        run(async (app) => {
            const before = await files(app, "default");
            const res = await put(app, "default", {
                files: [
                    { path: "memory/user/tea.md", content: "likes tea\n", baseHash: null },
                    { path: "memory/INDEX.md", content: "- [tea](user/tea.md)\n", append: true },
                ],
            });
            expect(res.statusCode).toBe(200);
            expect(res.json().files[0].hash).toBe(chatWorkspaceContentHash("likes tea\n"));
            expect(res.json().workspace.revision).not.toBe(before.workspace.revision);
            const after = await files(app, "default");
            expect(after.files.find((f: any) => f.path === "memory/INDEX.md").content).toBe("# Memory index\n\n- [tea](user/tea.md)\n");
            expect(after.workspace.fileCount).toBe(4);

            expect((await put(app, "default", { files: [{ path: "memory/user/tea.md", content: null }] })).statusCode).toBe(200);
            expect((await files(app, "default")).files.map((f: any) => f.path)).not.toContain("memory/user/tea.md");
        }));

    it("refuses stale writes all-or-nothing and reports the current hash", () =>
        run(async (app) => {
            const agents = (await files(app, "default")).files[0];
            const res = await put(app, "default", {
                files: [
                    { path: "memory/new.md", content: "new" },
                    { path: "AGENTS.md", content: "mine", baseHash: "stale" },
                ],
            });
            expect(res.statusCode).toBe(409);
            expect(res.json()).toEqual({ error: "conflict", conflicts: [{ path: "AGENTS.md", hash: agents.hash }] });
            expect((await files(app, "default")).files.map((f: any) => f.path)).not.toContain("memory/new.md");
            expect((await put(app, "default", { files: [{ path: "memory/INDEX.md", content: "x", baseHash: null }] })).statusCode).toBe(409);
            expect((await put(app, "default", { files: [{ path: "AGENTS.md", content: "mine", baseHash: agents.hash }] })).statusCode).toBe(200);
        }));

    it("rejects unsafe paths and content", () =>
        run(async (app) => {
            for (const path of ["../x.md", "memory/../../etc/passwd", "/etc/passwd", "memory\\a.md", "memory/.hidden.md", "run.sh", "memory/a.png"]) {
                expect((await put(app, "default", { files: [{ path, content: "x" }] })).statusCode).toBe(400);
            }
            expect((await put(app, "default", { files: [{ path: "memory/a.md", content: "a\u0000b" }] })).json()).toMatchObject({ problem: "binary" });
            expect((await put(app, "default", { files: [{ path: "memory/a.md", content: "\uD800" }] })).json()).toMatchObject({ problem: "not-utf8" });
            const big = "a".repeat(CHAT_WORKSPACE_MAX_FILE_BYTES + 1);
            expect((await put(app, "default", { files: [{ path: "memory/a.md", content: big }] })).json()).toMatchObject({ problem: "too-large" });
            expect((await put(app, "default", { files: [{ path: "memory/a.md", content: "1" }, { path: "memory/a.md", content: "2" }] })).json()).toMatchObject({ problem: "duplicate" });
            expect((await put(app, "../x", { files: [{ path: "memory/a.md", content: "1" }] })).statusCode).toBe(404);
            expect(kv.rows.some((r) => r.key.endsWith("memory/a.md"))).toBe(false);
        }));

    it("deletes workspaces except the default one", () =>
        run(async (app) => {
            await app.inject({ method: "POST", url: "/v1/chat-workspaces", headers, payload: { name: "School" } });
            expect((await app.inject({ method: "DELETE", url: "/v1/chat-workspaces/default", headers })).statusCode).toBe(400);
            expect((await app.inject({ method: "DELETE", url: "/v1/chat-workspaces/school", headers })).statusCode).toBe(200);
            expect((await app.inject({ method: "DELETE", url: "/v1/chat-workspaces/school", headers })).statusCode).toBe(404);
            expect(kv.rows.some((r) => r.key.includes("/school"))).toBe(false);
        }));
});

it("hides workspace rows from the generic KV API", async () => {
    kv.rows.push({ accountId: "u1", key: "@halohive/chat-ws/v1/meta/default", value: new Uint8Array([1]), version: 0, createdAt: new Date(), updatedAt: new Date() });
    expect((await kvList({ uid: "u1" })).items).toEqual([]);
    expect(await kvMutate({ uid: "u1" }, [{ key: "@halohive/chat-ws/v1/file/default/AGENTS.md", value: "eA==", version: -1 }])).toMatchObject({
        success: false,
        errors: [{ error: "reserved-key" }],
    });
});
