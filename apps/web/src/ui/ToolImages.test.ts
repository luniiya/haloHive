import { describe, expect, it, vi } from "vitest";

import { sessionMediaLoader } from "./mediaLoader";

const image = { path: "a/b.png", name: "b.png", mimeType: "image/png" };

describe("sessionMediaLoader", () => {
    it("reads each path once and makes a data URL", async () => {
        const read = vi.fn(async () => "QUJD");
        const load = sessionMediaLoader(read);
        expect(await load(image)).toBe("data:image/png;base64,QUJD");
        await load({ ...image });
        expect(read).toHaveBeenCalledTimes(1);
    });

    it("tries again after a failed read", async () => {
        const read = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValue("QQ==");
        const load = sessionMediaLoader(read);
        await expect(load(image)).rejects.toThrow("offline");
        expect(await load(image)).toBe("data:image/png;base64,QQ==");
    });
});
