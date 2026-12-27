import { api } from "./http";

type UsageContent = { t: string; v: unknown };

/** A provider-account usage record (plan limits). `content.v` is the plain snapshot. */
export const usageApi = {
    get: (recordId: string) =>
        api<{ content: UsageContent; metadata: { fetchedAt: number; status: string } }>(
            `/v3/connect/provider-account-usage/${encodeURIComponent(recordId)}`,
        ),
    /** Every usage record of the account: one per subscription. */
    list: () =>
        api<{ records: { recordId: string; content: UsageContent; metadata: { fetchedAt: number; staleAfterMs: number; status: string } }[] }>(
            "/v3/connect/provider-account-usage",
        ),
};
