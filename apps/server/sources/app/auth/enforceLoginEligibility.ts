import type { LoginEligibilityResult } from "@/app/auth/loginEligibilityResult";
import { db } from "@/storage/db";
import { log } from "@/utils/logging/log";

export async function enforceLoginEligibility(params: {
    accountId: string;
    env: NodeJS.ProcessEnv;
    now?: Date;
}): Promise<LoginEligibilityResult> {
    const accountId = params.accountId.toString().trim();
    if (!accountId) return { ok: false, statusCode: 401, error: "invalid-token" };

    let account: { id: string; disabledAt: Date | null } | null = null;
    try {
        account = await db.account.findUnique({
            where: { id: accountId },
            select: { id: true, disabledAt: true },
        });
    } catch (error) {
        log(
            { module: "auth-login-eligibility", level: "error" },
            "Failed to look up account for eligibility enforcement",
            { accountId, error },
        );
        return { ok: false, statusCode: 503, error: "upstream_error" };
    }
    if (!account) return { ok: false, statusCode: 401, error: "invalid-token" };
    if (account.disabledAt) return { ok: false, statusCode: 403, error: "account-disabled" };
    return { ok: true };
}
