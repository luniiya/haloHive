import { describe, expect, it } from "vitest";

import { isUnavailable, permissionRejection, readMachineStop, readRunnerStop } from "./stopModel";

describe("readMachineStop", () => {
    it("reads the strict statuses", () => {
        expect(readMachineStop({ status: "stopped" })).toBe("stopped");
        expect(readMachineStop({ status: "requested" })).toBe("requested");
        expect(readMachineStop({ message: "Session stopped" })).toBe("requested");
        expect(readMachineStop({ status: "not_found" })).toBe("fallback");
        expect(readMachineStop({ status: "incomplete", reason: "tracked_runner_absent" })).toBe("fallback");
        expect(readMachineStop({ status: "incomplete", reason: "signal_failed" })).toEqual({ failed: "Session stop incomplete: signal_failed" });
    });

    it("falls back when the daemon can't stop it, fails on other errors", () => {
        expect(readMachineStop({ error: "Session not found or failed to stop" })).toBe("fallback");
        expect(readMachineStop({ error: "x", errorCode: "RPC_METHOD_NOT_AVAILABLE" })).toBe("fallback");
        expect(readMachineStop({ error: "Forbidden", errorCode: "FORBIDDEN" })).toEqual({ failed: "Forbidden" });
        expect(readMachineStop(null)).toEqual({ failed: "Unsupported response from machine RPC" });
    });
});

describe("isUnavailable", () => {
    it("matches offline and missing methods only", () => {
        expect(isUnavailable({ code: "offline" })).toBe(true);
        expect(isUnavailable(new Error("RPC method not available"))).toBe(true);
        expect(isUnavailable(new Error("timed out"))).toBe(false);
    });
});

describe("acks", () => {
    it("runner stop fails only on success:false", () => {
        expect(readRunnerStop({ success: true })).toBeNull();
        expect(readRunnerStop(undefined)).toBeNull();
        expect(readRunnerStop({ success: false, message: "no" })).toBe("no");
    });

    it("permission answers need ok:true", () => {
        expect(permissionRejection({ ok: true })).toBeNull();
        expect(permissionRejection({ ok: false, errorMessage: "permission_request_expired" })).toBe("permission_request_expired");
        expect(permissionRejection(undefined)).toBe("Permission response was rejected");
    });
});
