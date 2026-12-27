import { describe, expect, it } from "vitest";

import { logTail, machineCheck, originOf } from "./systemStatusModel";

const here = { origin: "https://ai.example.com", accountId: "acc1" };

describe("machineCheck", () => {
    it("reads daemon state, server and account match, warnings worst first", () => {
        const c = machineCheck(
            {
                doctorSnapshot: {
                    capturedAt: "2026-11-27T10:00:00Z",
                    accountId: "acc1",
                    server: { serverUrl: "http://old" },
                    daemonStatus: {
                        server: { serverUrl: "http://127.0.0.1:3005", publicServerUrl: "https://AI.example.com/" },
                        daemon: { running: true, startedWithCliVersion: "0.3.1" },
                        service: { installed: false },
                    },
                    warnings: [
                        { code: "a", severity: "info", message: "fyi", repairCommands: [] },
                        { code: "b", severity: "error", message: "broken", repairCommands: ["hh daemon restart", ""] },
                        { code: "c", severity: "warning" },
                    ],
                },
            },
            here,
        );
        expect(c).toEqual({
            capturedAt: "2026-11-27T10:00:00Z",
            daemonRunning: true,
            serviceInstalled: false,
            cliVersion: "0.3.1",
            serverUrl: "https://AI.example.com/",
            sameServer: true,
            sameAccount: true,
            warnings: [
                { code: "b", severity: "error", message: "broken", commands: ["hh daemon restart"] },
                { code: "a", severity: "info", message: "fyi", commands: [] },
            ],
        });
    });

    it("flags another server or account, and unknown when nothing was said", () => {
        const other = machineCheck({ doctorSnapshot: { accountId: "acc2", server: { serverUrl: "https://elsewhere.dev" } } }, here);
        expect(other).toMatchObject({ sameServer: false, sameAccount: false, serverUrl: "https://elsewhere.dev", daemonRunning: null });
        expect(machineCheck(null, here)).toMatchObject({ sameServer: null, sameAccount: null, warnings: [] });
    });
});

it("originOf normalizes and rejects junk", () => {
    expect(originOf("https://X.me:443/a")).toBe("https://x.me");
    expect(originOf("nope")).toBeNull();
    expect(originOf(null)).toBeNull();
});

it("logTail reads ok and error answers", () => {
    expect(logTail({ ok: true, path: "/l/d.log", tail: "x\n" })).toEqual({ kind: "ok", path: "/l/d.log", text: "x\n" });
    expect(logTail({ ok: false, error: "No daemon log path available" })).toEqual({ kind: "error", message: "No daemon log path available" });
    expect(logTail(undefined)).toEqual({ kind: "error", message: "" });
});
