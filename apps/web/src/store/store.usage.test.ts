import { expect, it, vi } from "vitest";
import { usageApi } from "@/api/usage";
import { getState, loadPlanUsage } from "./store";

vi.mock("@/api/usage", () => ({ usageApi: { get: vi.fn(), list: vi.fn() } }));

it("refreshes the sidebar when a composer reading crosses the exhaustion threshold in either direction", async () => {
    const read = async (usedPct: number) => {
        const content = { t: "plain", v: { meters: [{ meterId: "five_hour", usedPct }] } };
        const metadata = { fetchedAt: Date.now(), staleAfterMs: 60_000, status: "ok" };
        vi.mocked(usageApi.get).mockResolvedValue({ content, metadata });
        vi.mocked(usageApi.list).mockResolvedValue({ records: [{ recordId: "plan", content, metadata }] });
        await loadPlanUsage(["plan"], (getState().planUsage.plan?.loadedAt ?? 0) + 1);
    };
    await read(97);
    expect(usageApi.list).not.toHaveBeenCalled();
    await read(98);
    expect(getState().subscriptions?.[0]?.meters[0]?.remainingPct).toBe(2);
    await read(100);
    expect(usageApi.list).toHaveBeenCalledTimes(1);
    await read(0);
    expect(getState().subscriptions?.[0]?.meters[0]?.remainingPct).toBe(100);
});
