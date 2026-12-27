import { describe, expect, it } from "vitest";

import { automaticQueueHead } from "./pendingQueueHead";

describe("automaticQueueHead", () => {
    it("skips blocked rows so one failed message does not stall the session", () => {
        const rows = [{ id: "a", deliveryState: "blocked" }, { id: "b", deliveryState: null }];
        expect(automaticQueueHead(rows)?.id).toBe("b");
    });

    it("waits on a row that is still being delivered, and is empty when every row is blocked", () => {
        expect(automaticQueueHead([{ id: "a", deliveryState: "delivering" }, { id: "b", deliveryState: null }])?.id).toBe("a");
        expect(automaticQueueHead([{ id: "a", deliveryState: "blocked" }])).toBeUndefined();
    });
});
