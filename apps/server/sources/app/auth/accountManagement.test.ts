import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ findUnique: vi.fn(), update: vi.fn() }));

vi.mock("@/storage/db", () => ({ db: { account: { findUnique: m.findUnique, update: m.update } } }));
vi.mock("./auth", () => ({ auth: {} }));
vi.mock("./authSessions", () => ({}));
vi.mock("./password", () => ({}));
vi.mock("./passwordAccounts", () => ({
    getRegistrationMode: vi.fn(),
    setRegistrationMode: vi.fn(),
    toAuthAccount: (row: { id: string; username: string; displayName: string | null; email?: string | null; isAdmin: boolean }) => ({ ...row, email: row.email ?? null }),
}));

const { updateOwnAccount } = await import("./accountManagement");

const row = { id: "a1", username: "lia", displayName: null, isAdmin: false };

describe("updateOwnAccount email", () => {
    beforeEach(() => vi.resetAllMocks());

    it("stores a normalized email", async () => {
        m.findUnique.mockResolvedValue(null);
        m.update.mockResolvedValue({ ...row, email: "lia@example.com" });

        const res = await updateOwnAccount({ accountId: "a1", email: " Lia@Example.com " });

        expect(m.update).toHaveBeenCalledWith(expect.objectContaining({ data: { email: "lia@example.com" } }));
        expect(res).toEqual({ ok: true, account: { ...row, email: "lia@example.com" } });
    });

    it("removes the email on an empty string or null", async () => {
        m.update.mockResolvedValue({ ...row, email: null });
        await updateOwnAccount({ accountId: "a1", email: "  " });
        await updateOwnAccount({ accountId: "a1", email: null });
        expect(m.update.mock.calls.map((c) => c[0].data)).toEqual([{ email: null }, { email: null }]);
        expect(m.findUnique).not.toHaveBeenCalled();
    });

    it("rejects an invalid email without writing", async () => {
        expect(await updateOwnAccount({ accountId: "a1", email: "nope" })).toEqual({ ok: false, statusCode: 400, error: "invalid-email" });
        expect(m.update).not.toHaveBeenCalled();
    });

    it("rejects an email another account uses", async () => {
        m.findUnique.mockResolvedValue({ id: "a2" });
        expect(await updateOwnAccount({ accountId: "a1", email: "x@example.com" })).toEqual({ ok: false, statusCode: 409, error: "email-taken" });
        expect(m.update).not.toHaveBeenCalled();
    });

    it("keeps the caller's own email", async () => {
        m.findUnique.mockResolvedValue({ id: "a1" });
        m.update.mockResolvedValue({ ...row, email: "x@example.com" });
        expect(await updateOwnAccount({ accountId: "a1", email: "x@example.com" })).toMatchObject({ ok: true });
    });

    it("maps a unique race on email to email-taken and on username to username-taken", async () => {
        m.findUnique.mockResolvedValue(null);
        const unique = (target: unknown) => Object.assign(new Error("unique"), { code: "P2002", meta: { target } });
        m.update.mockRejectedValueOnce(unique(["email"]));
        expect(await updateOwnAccount({ accountId: "a1", email: "x@example.com" })).toMatchObject({ error: "email-taken" });
        m.update.mockRejectedValueOnce(unique("Account_username_key"));
        expect(await updateOwnAccount({ accountId: "a1", username: "taken" })).toMatchObject({ error: "username-taken" });
    });
});
