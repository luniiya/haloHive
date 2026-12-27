import { expect, it } from "vitest";

import { LINE_MS, toasterLine } from "./toasterTalk";

it("takes turns between the agent and the toaster, the same for every screen", () => {
    const lines = Array.from({ length: 8 }, (_, i) => toasterLine(i * LINE_MS));
    expect(lines.map((l) => l.who)).toEqual(["agent", "toaster", "agent", "toaster", "agent", "toaster", "agent", "toaster"]);
    expect(new Set(lines.filter((l) => l.who === "agent").map((l) => l.text)).size).toBe(4);
    expect(toasterLine(5)).toEqual(toasterLine(LINE_MS - 1));
});
