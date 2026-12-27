import type { Socket } from "socket.io";

import type { SessionScopedSocketBinding } from "./sessionScopedBinding";

export interface HaloHiveSocketData {
    userId?: string;
    authSessionId?: string;
    clientType?: "session-scoped" | "user-scoped" | "machine-scoped";
    clientPurpose?: string;
    uiFocus?: Readonly<{ computer: boolean; focused: boolean }>;
    sessionId?: string;
    machineId?: string;
    connectedServiceIds?: readonly import("@halohive/protocol").ConnectedServiceId[];
    sessionScopedBinding?: SessionScopedSocketBinding;
}

/** The sole typed view of Socket.IO's application-owned per-socket data bag. */
export function readHaloHiveSocketData(socket: Socket): HaloHiveSocketData {
    return socket.data as unknown as HaloHiveSocketData;
}
