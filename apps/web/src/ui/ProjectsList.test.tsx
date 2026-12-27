import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { SessionRow } from "@/api/sessions";
import { withProjectToggled } from "@/sessions/projectsModel";
import type { AccountSettings } from "@/api/settings";
import { ProjectMenuItem, StoppedFold } from "./ProjectsList";

const account = vi.hoisted(() => ({ settings: null as unknown, save: vi.fn() }));
vi.mock("@/store/accountSettings", () => ({ useAccountSettings: () => ({ settings: account.settings, error: null, save: account.save }) }));

beforeEach(() => {
    vi.resetAllMocks();
    account.settings = null;
});
const rows = [{ id: "a" }, { id: "b" }] as SessionRow[];
const item = (r: SessionRow) => <i key={r.id}>{r.id}</i>;

describe("StoppedFold", () => {
    it("starts folded with a count, and opens when forced (search)", () => {
        const closed = renderToStaticMarkup(<StoppedFold rows={rows} item={item} />);
        expect(closed).toContain("Stopped (2)");
        expect(closed).toContain('aria-expanded="false"');
        expect(closed).not.toContain("<i>");
        expect(renderToStaticMarkup(<StoppedFold rows={rows} item={item} open />)).toContain("<i>a</i><i>b</i>");
    });

    it("renders nothing without stopped sessions", () => {
        expect(renderToStaticMarkup(<StoppedFold rows={[]} item={item} />)).toBe("");
    });
});

describe("ProjectMenuItem", () => {
    const item = () => renderToStaticMarkup(<ProjectMenuItem machineId="m1" path="/w/app" onDone={() => {}} />);

    it("waits for the account settings", () => {
        expect(item()).toBe("");
    });

    it("offers to add a folder that is not a project, and to remove one that is", () => {
        account.settings = {} as AccountSettings;
        expect(item()).toContain("Add as project");
        account.settings = withProjectToggled({} as AccountSettings, "m1", "/w/app", 1);
        expect(item()).toContain("Remove from projects");
    });
});
