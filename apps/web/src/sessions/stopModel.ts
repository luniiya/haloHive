/**
 * Stopping a session goes through the daemon that supervises it first (machine RPC
 * `stop-session`), as the old client did: the daemon can stop a runner that no longer answers
 * its own RPCs. When the daemon can't do it (not reachable, doesn't know the session, its runner
 * record is gone), the runner is asked to exit itself with `killSession`.
 */
export const MACHINE_STOP_RPC = "stop-session";
export const RUNNER_STOP_RPC = "killSession";

export type MachineStop = "stopped" | "requested" | "fallback" | { failed: string };

const isObject = (v: unknown): v is Record<string, unknown> => Boolean(v) && typeof v === "object";

const UNAVAILABLE_CODES = new Set(["offline", "RPC_METHOD_NOT_AVAILABLE", "RPC_METHOD_NOT_FOUND"]);

/** True when the error says the target can't take the call at all, not that the call failed. */
export function isUnavailable(error: unknown): boolean {
    const e = error as { code?: unknown; message?: unknown } | null;
    if (typeof e?.code === "string" && UNAVAILABLE_CODES.has(e.code)) return true;
    const message = typeof e?.message === "string" ? e.message.toLowerCase() : "";
    return message === "method not found" || message.includes("rpc method not available") || message.includes("connect_error");
}

/** Reads the daemon's answer to `stop-session`. */
export function readMachineStop(response: unknown): MachineStop {
    if (!isObject(response)) return { failed: "Unsupported response from machine RPC" };
    const { status, reason, message, error, errorCode } = response;
    if (status === "stopped") return "stopped";
    if (status === "requested" || message === "Session stopped") return "requested";
    if (status === "not_found") return "fallback";
    if (status === "incomplete") return reason === "tracked_runner_absent" ? "fallback" : { failed: `Session stop incomplete: ${String(reason)}` };
    if (typeof error === "string") {
        const text = error.toLowerCase();
        if (isUnavailable({ code: errorCode, message: error }) || /session not found|failed to stop/.test(text)) return "fallback";
        return { failed: error };
    }
    return { failed: "Unsupported response from machine RPC" };
}

/** The runner's `killSession` answer: fine unless it says it failed. */
export function readRunnerStop(response: unknown): string | null {
    if (isObject(response) && response.success === false) return typeof response.message === "string" ? response.message : "Stop failed";
    return null;
}

/** The agent acknowledges a permission answer with `{ ok: true }`; anything else was not applied. */
export function permissionRejection(result: unknown): string | null {
    if (isObject(result) && result.ok === true) return null;
    if (isObject(result) && typeof result.errorMessage === "string") return result.errorMessage;
    return "Permission response was rejected";
}
