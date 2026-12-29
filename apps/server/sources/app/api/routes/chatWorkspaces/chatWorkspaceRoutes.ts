import { z } from "zod";
import {
    CHAT_WORKSPACE_MAX_FILE_BYTES,
    CHAT_WORKSPACE_MAX_WRITES_PER_REQUEST,
    ChatWorkspaceCreateRequestSchema,
    ChatWorkspacePutRequestSchema,
} from "@halohive/protocol";

import { type Fastify } from "../../types";
import {
    createChatWorkspace,
    deleteChatWorkspace,
    getChatWorkspaceFiles,
    listChatWorkspaces,
    writeChatWorkspaceFiles,
} from "@/app/chatWorkspaces/chatWorkspaceStore";

const slugParams = z.object({ slug: z.string().max(64) });

/** A full batch of max-size files, JSON-escaped, plus room for the envelope. */
const PUT_BODY_LIMIT = 4 * CHAT_WORKSPACE_MAX_FILE_BYTES * 2 + 64 * 1024;

/** Chat workspaces: shared `AGENTS.md`, `CLAUDE.md` and `memory/` for chats, synced across machines. */
export function chatWorkspaceRoutes(app: Fastify) {
    app.get("/v1/chat-workspaces", { preHandler: app.authenticate }, async (request, reply) => {
        return reply.send({ workspaces: await listChatWorkspaces(request.userId) });
    });

    app.post(
        "/v1/chat-workspaces",
        { preHandler: app.authenticate, schema: { body: ChatWorkspaceCreateRequestSchema } },
        async (request, reply) => {
            const result = await createChatWorkspace(request.userId, request.body);
            if (result.status === "created") return reply.code(201).send({ workspace: result.workspace });
            if (result.status === "exists") return reply.code(409).send({ error: "exists" });
            if (result.status === "limit") return reply.code(409).send({ error: "limit" });
            return reply.code(400).send({ error: "invalid-slug" });
        },
    );

    app.get(
        "/v1/chat-workspaces/:slug/files",
        { preHandler: app.authenticate, schema: { params: slugParams } },
        async (request, reply) => {
            const result = await getChatWorkspaceFiles(request.userId, request.params.slug);
            if (!result) return reply.code(404).send({ error: "not-found" });
            return reply.send(result);
        },
    );

    app.put(
        "/v1/chat-workspaces/:slug/files",
        {
            preHandler: app.authenticate,
            bodyLimit: PUT_BODY_LIMIT,
            schema: { params: slugParams, body: ChatWorkspacePutRequestSchema },
        },
        async (request, reply) => {
            const { files } = request.body;
            if (files.length > CHAT_WORKSPACE_MAX_WRITES_PER_REQUEST) return reply.code(400).send({ error: "too-many-writes" });
            const result = await writeChatWorkspaceFiles(request.userId, request.params.slug, files);
            if (result.status === "ok") return reply.send({ workspace: result.workspace, files: result.files });
            if (result.status === "conflict") return reply.code(409).send({ error: "conflict", conflicts: result.conflicts });
            if (result.status === "not-found") return reply.code(404).send({ error: "not-found" });
            return reply.code(400).send({ error: "invalid", path: result.path, problem: result.problem });
        },
    );

    app.delete(
        "/v1/chat-workspaces/:slug",
        { preHandler: app.authenticate, schema: { params: slugParams } },
        async (request, reply) => {
            const result = await deleteChatWorkspace(request.userId, request.params.slug);
            if (result === "deleted") return reply.send({ ok: true });
            if (result === "protected") return reply.code(400).send({ error: "protected" });
            return reply.code(404).send({ error: "not-found" });
        },
    );
}
