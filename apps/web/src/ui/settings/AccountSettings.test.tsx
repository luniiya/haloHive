import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { ApiError } from "@/api/http";
import { authErrorKey } from "@/api/authErrors";
import { DeviceList } from "../DeviceList";
import { AccountRow } from "./AccountSettings";

const device = (id: string, current: boolean) => ({ id, kind: "web" as const, label: "haloHive web", userAgent: "Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0", ip: "10.0.0.2", createdAt: 1, lastSeenAt: Date.now(), current, online: current });

describe("account settings", () => {
    it("shows the placeholder when a field is empty", () => {
        const html = renderToStaticMarkup(<AccountRow label="Email" value={null} empty="No email yet" action="Add" testId="account-email" onEdit={() => {}} />);
        expect(html).toContain("No email yet");
        expect(html).toContain("account-email-edit");
    });

    it("lists devices by browser and only offers to sign out the other ones", () => {
        const html = renderToStaticMarkup(<DeviceList devices={[device("me", true), device("other", false)]} onRevoke={() => {}} />);
        expect(html).toContain("Firefox · Linux");
        expect(html).not.toContain("revoke-me");
        expect(html).toContain("revoke-other");
    });

    it("maps the new server errors to messages", () => {
        expect(authErrorKey(new ApiError(400, "invalid-password"))).toBe("errInvalidPassword");
        expect(authErrorKey(new ApiError(400, "invalid-email"))).toBe("errInvalidEmail");
        expect(authErrorKey(new ApiError(409, "email-taken"))).toBe("errEmailTaken");
    });
});
