import { beforeEach, describe, expect, it, vi } from "vitest";

import { buildProviderAccountUsageRecordId } from "@halohive/protocol";

import { withAuthenticatedTestApp } from "@/app/api/testkit/sqliteFastify";

const m = vi.hoisted(() => ({ list: vi.fn(), findAccount: vi.fn(), mode: vi.fn() }));

vi.mock("@/storage/db", () => ({ db: { account: { findUnique: m.findAccount } } }));
vi.mock("@/app/encryption/accountEncryptionMode", () => ({ resolveEffectiveAccountEncryptionModeFromAccountRow: m.mode }));
vi.mock("./providerAccountUsage", async (importOriginal) => ({
    ...(await importOriginal<typeof import("./providerAccountUsage")>()),
    listProviderAccountUsageRecords: m.list,
}));

const { registerProviderAccountUsageRoutesV3 } = await import("./providerAccountUsageRoutesV3");

const recordKey = { providerId: "claude", accountSubjectId: "subject-1", subjectKind: "unknown", quotaScope: "account" } as const;
const REC = buildProviderAccountUsageRecordId(recordKey);
const snapshot = () => ({
    v: 1,
    recordId: REC,
    recordKey,
    providerId: "claude",
    accountSubject: { kind: "provisionalLocalSubject", id: "subject-1", mergeKey: "subject-1" },
    observedAtMs: 5,
    fetchedAtMs: 5,
    staleAfterMs: 300000,
    source: "runtimeSignal",
    confidence: "confirmed",
    state: "loaded_data",
    planLabel: null,
    accountLabel: null,
    meters: [],
});

const get = (app: any) => app.inject({ method: "GET", url: "/v3/connect/provider-account-usage", headers: { "x-test-user-id": "u1" } });

describe("GET /v3/connect/provider-account-usage", () => {
    beforeEach(() => {
        vi.resetAllMocks();
        m.findAccount.mockResolvedValue({ publicKey: null, encryptionMode: "plain" });
        m.mode.mockReturnValue("plain");
    });

    it("lists every plain record of the account and skips sealed or broken ones", async () => {
        m.list.mockResolvedValue([
            { recordId: REC, payloadMode: "plain_json_v1", status: "ok", snapshot: snapshot(), fetchedAt: 9, staleAfterMs: 1 },
            { recordId: "paug_v1_cccccccccc", payloadMode: "plain_json_v1", status: "ok", snapshot: { broken: true }, fetchedAt: 7, staleAfterMs: 1 },
            { recordId: "paug_v1_bbbbbbbbbb", payloadMode: "sealed_v1", status: "ok", fetchedAt: 8, staleAfterMs: 1 },
        ]);
        await withAuthenticatedTestApp(registerProviderAccountUsageRoutesV3, async (app) => {
            const res = await get(app);
            expect(res.statusCode).toBe(200);
            const body = res.json();
            expect(body.records.map((r: any) => r.recordId)).toEqual([REC]);
            expect(body.records[0].content.t).toBe("plain");
            expect(body.records[0].metadata).toEqual({ fetchedAt: 9, staleAfterMs: 1, status: "ok" });
            expect(m.list).toHaveBeenCalledWith({ accountId: "u1" });
        });
    });

    it("returns an empty list for an encrypted account", async () => {
        m.mode.mockReturnValue("e2ee");
        await withAuthenticatedTestApp(registerProviderAccountUsageRoutesV3, async (app) => {
            expect((await get(app)).json()).toEqual({ records: [] });
            expect(m.list).not.toHaveBeenCalled();
        });
    });
});
