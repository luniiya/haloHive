import { io, type Socket } from "socket.io-client";

/** Server push: `update` carries persisted changes, `ephemeral` carries live activity. */
export type UpdateBody = { t: string; [key: string]: unknown };
export type UpdateEvent = { id: string; seq: number; body: UpdateBody; createdAt: number };
export type EphemeralEvent = { type: string; id?: string; [key: string]: unknown };

type Handlers = {
    onUpdate: (e: UpdateEvent) => void;
    onEphemeral: (e: EphemeralEvent) => void;
    onStatus: (connected: boolean) => void;
};

export type UpdatesConnection = {
    close: () => void;
    /** Calls a session or machine RPC (`<id>:<method>`) with plain params. Resolves with the result. */
    /** `asSession` names the session a machine call acts on; the relay checks edit access to it. */
    rpc: (target: string, method: string, params: unknown, timeoutMs?: number, asSession?: string) => Promise<unknown>;
    /** Writes session metadata if it is still at `expectedVersion`. */
    updateMetadata: (sid: string, metadata: string, expectedVersion: number) => Promise<MetadataAck>;
    /** Moves the user's read cursor forward (never back). */
    updateReadCursor: (sid: string, lastViewedSessionSeq: number) => Promise<{ result: string; lastViewedSessionSeq?: number }>;
    /** Writes machine metadata if it is still at `expectedVersion`. */
    updateMachineMetadata: (machineId: string, metadata: string, expectedVersion: number) => Promise<MetadataAck>;
};

export type MetadataAck =
    | { result: "success" | "version-mismatch"; version: number; metadata: string }
    | { result: "error" | "forbidden" };

type RpcAck = { ok?: boolean; result?: unknown; error?: string; errorCode?: string };

export class RpcCallError extends Error {
    constructor(message: string, readonly code?: string) {
        super(message);
    }
}

/** How long an RPC waits for a socket that is still connecting (page just opened, or reconnecting). */
export const CONNECT_WAIT_MS = 5000;

type ConnectAware = { connected: boolean; once: (ev: "connect", fn: () => void) => unknown; off: (ev: "connect", fn: () => void) => unknown };

/** Resolves true once the socket is connected, or false after `ms`. */
export function waitConnected(socket: ConnectAware, ms: number): Promise<boolean> {
    if (socket.connected) return Promise.resolve(true);
    return new Promise((resolve) => {
        const on = () => {
            clearTimeout(timer);
            resolve(true);
        };
        const timer = setTimeout(() => {
            socket.off("connect", on);
            resolve(socket.connected);
        }, ms);
        socket.once("connect", on);
    });
}

/** One user-scoped socket for the whole app. */
export function connectUpdates(token: string, handlers: Handlers): UpdatesConnection {
    const socket: Socket = io(window.location.origin, {
        path: "/v1/updates/",
        auth: { token, clientType: "user-scoped" },
        transports: ["websocket"],
        reconnection: true,
        reconnectionDelay: 1000,
        reconnectionDelayMax: 10_000,
    });
    socket.on("connect", () => handlers.onStatus(true));
    socket.on("disconnect", () => handlers.onStatus(false));
    socket.on("update", (e: UpdateEvent) => handlers.onUpdate(e));
    socket.on("ephemeral", (e: EphemeralEvent) => handlers.onEphemeral(e));
    return {
        close: () => {
            socket.removeAllListeners();
            socket.disconnect();
        },
        rpc: async (target, method, params, timeoutMs = 30_000, asSession) => {
            if (!(await waitConnected(socket, Math.min(CONNECT_WAIT_MS, timeoutMs)))) throw new RpcCallError("offline", "offline");
            const ack = (await socket.timeout(timeoutMs).emitWithAck("rpc-call", {
                method: `${target}:${method}`,
                params,
                ...(asSession ? { authorization: { kind: "session.write", sessionId: asSession } } : {}),
            })) as RpcAck;
            if (!ack?.ok) throw new RpcCallError(ack?.error ?? "RPC failed", ack?.errorCode);
            const result = ack.result as { ok?: unknown; error?: unknown; errorCode?: unknown } | undefined;
            // The target can answer with its own failure envelope.
            if (result && result.ok === false && typeof result.error === "string")
                throw new RpcCallError(result.error, typeof result.errorCode === "string" ? result.errorCode : undefined);
            return ack.result;
        },
        updateMetadata: async (sid, metadata, expectedVersion) => {
            if (!socket.connected) throw new RpcCallError("offline", "offline");
            return (await socket.timeout(15_000).emitWithAck("update-metadata", { sid, metadata, expectedVersion })) as MetadataAck;
        },
        updateReadCursor: async (sid, lastViewedSessionSeq) => {
            if (!socket.connected) throw new RpcCallError("offline", "offline");
            return (await socket.timeout(15_000).emitWithAck("update-read-cursor", { sid, lastViewedSessionSeq })) as { result: string; lastViewedSessionSeq?: number };
        },
        updateMachineMetadata: async (machineId, metadata, expectedVersion) => {
            if (!socket.connected) throw new RpcCallError("offline", "offline");
            return (await socket.timeout(15_000).emitWithAck("machine-update-metadata", { machineId, metadata, expectedVersion })) as MetadataAck;
        },
    };
}
