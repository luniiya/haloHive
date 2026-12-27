import { isTimeout } from "./sendModel";

/** Why a call to a session's machine failed, as copy the reader can act on. */
export type RpcProblem = "problemNoConnection" | "problemMachineOffline" | "problemTimeout" | "problemFileGone" | "problemTooLarge";

/** The known reason behind an RPC failure, or null when only the raw message says anything. */
export function rpcProblem(error: unknown): RpcProblem | null {
    const e = error as { message?: unknown; code?: unknown } | null;
    const code = typeof e?.code === "string" ? e.code : "";
    const message = typeof e?.message === "string" ? e.message : "";
    if (code === "offline" || message === "offline") return "problemNoConnection";
    if (code === "RPC_METHOD_NOT_AVAILABLE" || /method not available|machine.*(offline|unavailable)/i.test(message)) return "problemMachineOffline";
    if (isTimeout(error)) return "problemTimeout";
    if (/ENOENT|no such file|does not exist|not found/i.test(message)) return "problemFileGone";
    if (/too large/i.test(message)) return "problemTooLarge";
    return null;
}

/** What to show after "Not sent.": a translated problem key, the raw message, or nothing. */
export function sendFailureDetail(error: string | undefined): { key: RpcProblem } | { raw: string } | null {
    if (!error) return null;
    const key = rpcProblem({ message: error });
    return key ? { key } : { raw: error };
}
