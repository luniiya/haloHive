import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { AccountSettings } from "@/api/settings";
import { withOfficeEnabled } from "@/office/officeSettingsModel";
import { EmptyMain } from "./EmptyMain";

const account = vi.hoisted(() => ({ settings: null as AccountSettings | null, error: null as string | null }));
const storeState = vi.hoisted(() => ({ sessions: {} as Record<string, unknown> }));
const officeProps = vi.hoisted(() => ({ last: null as { styleId: string | null; editable?: boolean; fill?: boolean } | null }));

vi.mock("@/store/store", () => ({
    useStore: (select: (s: typeof storeState) => unknown) => select(storeState),
}));

vi.mock("@/store/accountSettings", () => ({
    useAccountSettings: () => ({ settings: account.settings, error: account.error, save: vi.fn() }),
}));

vi.mock("@/office/OfficeView", () => ({
    OfficeView: (props: { styleId: string | null; editable?: boolean; fill?: boolean }) => {
        officeProps.last = props;
        return <div data-testid="office" data-editable={props.editable ? "true" : "false"} />;
    },
}));

const media = vi.hoisted(() => ({ phone: false }));

vi.mock("./useMediaQuery", () => ({
    PHONE: "(max-width: 640px)",
    useMediaQuery: () => media.phone,
}));

beforeEach(() => {
    vi.resetAllMocks();
    account.settings = null;
    account.error = null;
    officeProps.last = null;
    media.phone = false;
});

describe("EmptyMain", () => {
    it("renders the Hive in editable mode when enabled so desktop home shows the edit pencil bubble", () => {
        account.settings = withOfficeEnabled({} as AccountSettings, true);
        const html = renderToStaticMarkup(
            <MemoryRouter>
                <EmptyMain />
            </MemoryRouter>,
        );
        expect(html).toContain('data-testid="office"');
        expect(html).toContain('data-editable="true"');
        expect(officeProps.last?.editable).toBe(true);
    });

    it("falls back to the empty state when the Hive is disabled", () => {
        account.settings = withOfficeEnabled({} as AccountSettings, false);
        const html = renderToStaticMarkup(
            <MemoryRouter>
                <EmptyMain />
            </MemoryRouter>,
        );
        expect(html).not.toContain('data-testid="office"');
        expect(html).toContain("empty-main");
    });

    it("does not mount the Hive behind the phone's home list, where it would animate unseen", () => {
        account.settings = withOfficeEnabled({} as AccountSettings, true);
        media.phone = true;
        const html = renderToStaticMarkup(
            <MemoryRouter initialEntries={["/"]}>
                <EmptyMain />
            </MemoryRouter>,
        );
        expect(html).not.toContain('data-testid="office"');
    });

    it("still renders on a phone route that shows the pane", () => {
        account.settings = withOfficeEnabled({} as AccountSettings, false);
        media.phone = true;
        const html = renderToStaticMarkup(
            <MemoryRouter initialEntries={["/nowhere"]}>
                <EmptyMain />
            </MemoryRouter>,
        );
        expect(html).toContain("empty-main");
    });
});
