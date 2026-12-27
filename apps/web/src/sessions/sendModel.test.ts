import { describe, expect, it } from "vitest";

import { canFallBackToCommit, isTimeout, supportsInFlightSteer } from "./sendModel";

const err = (message: string, code?: string) => Object.assign(new Error(message), { code });

describe("canFallBackToCommit", () => {
    it("falls back when the runner can't take the RPC", () => {
        expect(canFallBackToCommit(err("offline", "offline"))).toBe(true);
        expect(canFallBackToCommit(err("x", "RPC_METHOD_NOT_AVAILABLE"))).toBe(true);
        expect(canFallBackToCommit(err("RPC method not available"))).toBe(true);
        expect(canFallBackToCommit(err("x", "session_user_message_unhandled"))).toBe(true);
    });

    it("does not fall back on a real rejection or a timeout", () => {
        expect(canFallBackToCommit(err("Invalid params", "session_user_message_invalid_input"))).toBe(false);
        expect(canFallBackToCommit(err("operation has timed out"))).toBe(false);
        expect(canFallBackToCommit(null)).toBe(false);
    });
});

describe("isTimeout", () => {
    it("spots the socket ack timeout", () => {
        expect(isTimeout(err("operation has timed out"))).toBe(true);
        expect(isTimeout(err("boom"))).toBe(false);
    });
});

describe("supportsInFlightSteer", () => {
    it("returns false when agentState capabilities disable in-flight steering", () => {
        expect(supportsInFlightSteer(JSON.stringify({ capabilities: { inFlightSteerSupported: false } }))).toBe(false);
        expect(supportsInFlightSteer(JSON.stringify({ capabilities: { inFlightSteer: false } }))).toBe(false);
    });

    it("returns true when enabled, unreported, or malformed", () => {
        expect(supportsInFlightSteer(JSON.stringify({ capabilities: { inFlightSteerSupported: true } }))).toBe(true);
        expect(supportsInFlightSteer(JSON.stringify({}))).toBe(true);
        expect(supportsInFlightSteer(null)).toBe(true);
        expect(supportsInFlightSteer("not-json")).toBe(true);
    });
});
