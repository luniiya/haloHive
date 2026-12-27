import { describe, expect, it } from "vitest";

import type { MachineRow } from "@/api/machines";
import { choiceOf, machineRetentionStatus, needsConfirmation, policyOf, readPolicy, retentionPolicy, withRetention } from "./claudeRetentionModel";

const b64 = (v: unknown) => btoa(JSON.stringify({ t: "plain", v }));
const row = (report: unknown, sourceOver: Record<string, unknown> = {}): MachineRow => ({
    id: "m",
    metadata: b64({ host: "m", happyCliVersion: "0.3.0" }),
    metadataVersion: 1,
    daemonState: b64({ pid: 7, startedAt: 100, providerSettingsSourceV1: { pid: 7, startedAt: 100, cliVersion: "0.3.0", ...sourceOver }, providerSettingsV1: { claude: report } }),
    active: true,
    activeAt: 1,
    revokedAt: null,
    replacedByMachineId: null,
});
const year = { mode: "days", days: 365 } as const;

describe("policy", () => {
    it("reads, maps to choices and back, and writes", () => {
        expect(readPolicy({ mode: "days", days: 0 })).toBeNull();
        expect(readPolicy({ mode: "providerDefault", x: 1 })).toBeNull();
        expect(retentionPolicy({ claudeSessionRetentionV1: year })).toEqual(year);
        expect(choiceOf(null)).toBe("unmanaged");
        expect(choiceOf({ mode: "days", days: 36500 })).toBe("century");
        expect(choiceOf({ mode: "days", days: 90 })).toBe("custom");
        expect(policyOf("custom", " 90 ")).toEqual({ mode: "days", days: 90 });
        expect(policyOf("custom", "1.5")).toBe("invalid");
        expect(policyOf("custom", "0")).toBe("invalid");
        expect(withRetention({ a: 1, claudeSessionRetentionV1: year }, null)).toEqual({ a: 1 });
        expect(withRetention({}, { mode: "providerDefault" })).toEqual({ claudeSessionRetentionV1: { mode: "providerDefault" } });
    });
});

describe("machine status", () => {
    it("trusts only a report from the running daemon", () => {
        const report = { policy: year, targets: [{ id: "native", status: "applied", currentDays: 365 }] };
        expect(machineRetentionStatus(row(report), year)).toBe("applied");
        expect(machineRetentionStatus(row(report, { pid: 8 }), year)).toBe("unknown");
        expect(machineRetentionStatus(row(report), { mode: "days", days: 30 })).toBe("pending");
        expect(machineRetentionStatus(row({ policy: null, targets: [{ id: "native", status: "unmanaged", currentDays: null }] }), null)).toBe("unmanagedStatus");
        expect(machineRetentionStatus(row({ policy: year, targets: [{ id: "native", status: "managed", currentDays: 30 }] }), year)).toBe("managed");
        expect(machineRetentionStatus(row({ status: "error" }), year)).toBe("error");
    });

    it("asks before a change that could delete history sooner", () => {
        const at365 = row({ policy: year, targets: [{ id: "native", status: "applied", currentDays: 365 }] });
        expect(needsConfirmation(null, year, [at365])).toBe(false);
        expect(needsConfirmation({ mode: "days", days: 36500 }, year, [at365])).toBe(false);
        expect(needsConfirmation({ mode: "days", days: 30 }, year, [at365])).toBe(true);
        expect(needsConfirmation({ mode: "providerDefault" }, year, [at365])).toBe(true);
        expect(needsConfirmation({ mode: "days", days: 36500 }, null, [])).toBe(true);
    });
});
