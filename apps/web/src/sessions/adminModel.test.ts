import { expect, it } from "vitest";

import type { AdminUser } from "@/api/admin";
import { deviceName, formatUptime, sortUsers } from "./adminModel";

it("sortUsers: admins, then active, then name", () => {
    const u = (username: string, isAdmin: boolean, disabledAt: number | null) => ({ id: username, username, isAdmin, disabledAt }) as AdminUser;
    expect(sortUsers([u("zed", false, null), u("amy", false, 5), u("bob", false, null), u("root", true, null)]).map((x) => x.username)).toEqual(["root", "bob", "zed", "amy"]);
});

it("formatUptime", () => {
    expect(formatUptime(59)).toBe("0m");
    expect(formatUptime(3 * 3600 + 120)).toBe("3h 2m");
    expect(formatUptime(2 * 86400 + 5 * 3600)).toBe("2d 5h");
});

it("deviceName", () => {
    expect(deviceName({ kind: "cli", label: null, userAgent: null })).toBe("hh CLI");
    expect(deviceName({ kind: "web", label: " Phone ", userAgent: null })).toBe("Phone");
    expect(deviceName({ kind: "web", label: null, userAgent: "Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0" })).toBe("Firefox · Linux");
    expect(deviceName({ kind: "web", label: null, userAgent: "Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/141 Mobile Safari/537.36" })).toBe("Chrome · Android");
    expect(deviceName({ kind: "web", label: "haloHive web", userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 15_1) AppleWebKit/605.1.15 Version/18.1 Safari/605.1.15" })).toBe("Safari · macOS");
});
