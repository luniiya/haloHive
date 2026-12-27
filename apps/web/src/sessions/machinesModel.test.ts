import { describe, expect, it } from "vitest";

import type { MachineRow } from "@/api/machines";
import type { SessionRow } from "@/api/sessions";
import { applyMachineUpdate, encodeMachineBlob, machineDetail, machineSessions, machineTerminalEnabled, withDisplayName, machineSetupCommands } from "./machinesModel";
import { decodeMachineBlob } from "./newSessionModel";

const row = (over: Partial<MachineRow> = {}): MachineRow => ({
    id: "m1",
    metadata: encodeMachineBlob({ host: "devbox", platform: "linux", homeDir: "/home/a", happyCliVersion: "0.2.22" }),
    metadataVersion: 1,
    daemonState: encodeMachineBlob({ pid: 42, httpPort: 7777, startTime: 1000, startedWithCliVersion: "0.2.21" }),
    daemonStateVersion: 1,
    active: true,
    activeAt: 5,
    revokedAt: null,
    replacedByMachineId: null,
    ...over,
});

it("encodeMachineBlob round-trips, including non-ASCII", () => {
    expect(decodeMachineBlob(encodeMachineBlob({ displayName: "Café 机器" }))).toEqual({ displayName: "Café 机器" });
});

describe("machineDetail", () => {
    it("reads metadata and daemon state", () => {
        const d = machineDetail(row());
        expect(d).toMatchObject({ name: "devbox", host: "devbox", platform: "linux", cliVersion: "0.2.22", online: true });
        expect(d.daemon).toEqual({ pid: 42, httpPort: 7777, startedAt: 1000, cliVersion: "0.2.21", status: null });
    });
    it("prefers the display name and survives missing blobs", () => {
        expect(machineDetail(row({ metadata: encodeMachineBlob({ host: "h", displayName: "Desk" }) })).name).toBe("Desk");
        const d = machineDetail(row({ metadata: null, daemonState: null }));
        expect(d.name).toBe("m1");
        expect(d.daemon.pid).toBeNull();
    });
});

it("withDisplayName sets, trims and clears", () => {
    expect(withDisplayName({ host: "h" }, "  Desk ")).toEqual({ host: "h", displayName: "Desk" });
    expect(withDisplayName({ host: "h", displayName: "Desk" }, " ")).toEqual({ host: "h" });
});

it("machineSessions keeps this machine's live sessions, newest first", () => {
    const s = (id: string, machineId: string, at: number, archivedAt: number | null = null) =>
        ({ id, seq: 1, createdAt: 0, updatedAt: at, active: false, activeAt: 0, archivedAt, metadata: JSON.stringify({ machineId }), metadataVersion: 1, agentState: null, agentStateVersion: 1 }) as SessionRow;
    expect(machineSessions([s("a", "m1", 1), s("b", "m2", 9), s("c", "m1", 5), s("d", "m1", 7, 3), { ...s("e", "m1", 2), metadata: "junk" }], "m1").map((x) => x.id)).toEqual(["c", "a"]);
});

describe("applyMachineUpdate", () => {
    it("takes newer metadata and daemon state only", () => {
        const fresh = encodeMachineBlob({ host: "new" });
        const out = applyMachineUpdate([row()], { t: "update-machine", machineId: "m1", metadata: { value: fresh, version: 2 }, daemonState: { value: null, version: 1 } })!;
        expect(out[0]!.metadata).toBe(fresh);
        expect(out[0]!.metadataVersion).toBe(2);
        expect(out[0]!.daemonState).toBe(row().daemonState);
        expect(applyMachineUpdate([row()], { machineId: "m1", metadata: { value: fresh, version: 1 } })![0]!.metadata).toBe(row().metadata);
    });
    it("copies presence and revocation, ignores unknown machines", () => {
        expect(applyMachineUpdate([row()], { machineId: "m1", active: false, activeAt: 9, revokedAt: 10 })![0]).toMatchObject({ active: false, activeAt: 9, revokedAt: 10 });
        const list = [row()];
        expect(applyMachineUpdate(list, { machineId: "zz", active: false })).toBe(list);
    });
});

describe("machineSetupCommands", () => {
    it("installs from this server and sets the relay to it", () => {
        expect(machineSetupCommands("https://ai.example.com/")).toEqual({
            install: "curl -fsSL https://ai.example.com/install.sh | sh",
            setup: `hh setup --relay "https://ai.example.com"`,
        });
    });
});

it("machineTerminalEnabled is on only when the machine's daemon says so", () => {
    const on = row({ id: "on", metadata: encodeMachineBlob({ host: "a", daemonTerminalEnabled: true }) });
    const old = row({ id: "old" });
    expect(machineTerminalEnabled([on, old], "on")).toBe(true);
    expect(machineTerminalEnabled([on, old], "old")).toBe(false);
    expect(machineTerminalEnabled([on, old], "gone")).toBe(false);
    expect(machineTerminalEnabled(null, "on")).toBe(false);
    expect(machineTerminalEnabled([on], null)).toBe(false);
});
