import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { MachineRow } from "@/api/machines";
import type { SessionRow } from "@/api/sessions";
import type { AccountSettings } from "@/api/settings";
import { projectKey, withProjectToggled } from "@/sessions/projectsModel";
import { OfficeDeskPanel, OfficeEmptyPanel } from "./OfficeDeskPanel";
import type { Item } from "./officeModel";

const account = vi.hoisted(() => ({ settings: {} as AccountSettings }));
const storeState = vi.hoisted(() => ({ machines: [] as MachineRow[] | null, sessions: {} as Record<string, SessionRow> }));

vi.mock("@/store/accountSettings", () => ({
    useAccountSettings: () => ({ settings: account.settings, error: null, save: vi.fn() }),
}));

vi.mock("@/store/store", () => ({
    useStore: (select: (s: typeof storeState) => unknown) => select(storeState),
    loadMachines: vi.fn().mockResolvedValue(undefined),
}));

const encodeMeta = (v: Record<string, unknown>) => btoa(JSON.stringify({ t: "plain", v }));

beforeEach(() => {
    vi.resetAllMocks();
    account.settings = {};
    storeState.machines = [
        {
            id: "m1",
            metadata: encodeMeta({ host: "devbox", homeDir: "/home/user" }),
            metadataVersion: 1,
            daemonState: null,
            daemonStateVersion: 0,
            active: true,
            activeAt: 100,
            createdAt: 1,
            updatedAt: 100,
            revokedAt: null,
            replacedByMachineId: null,
        } as MachineRow,
    ];
    storeState.sessions = {
        s1: {
            id: "s1",
            active: true,
            activeAt: 100,
            updatedAt: 100,
            metadata: JSON.stringify({ machineId: "m1", path: "/home/user/haloHive" }),
        } as SessionRow,
    };
});

describe("OfficeDeskPanel", () => {
    it("offers Any project plus bookmarked projects only, picked Any by default", () => {
        account.settings = withProjectToggled({}, "m1", "/workspace/haloHive", 1);
        const desk: Item = { id: "desk-1", kind: "desk", col: 2, row: 3 };
        const html = renderToStaticMarkup(
            <MemoryRouter>
                <OfficeDeskPanel desk={desk} mode="view" onApply={vi.fn()} onClose={vi.fn()} />
            </MemoryRouter>,
        );
        expect(html).toContain('data-testid="office-desk-panel"');
        expect(html).toMatch(/aria-checked="true"[^>]*data-testid="office-desk-mode-any"/);
        expect(html).toContain(`data-testid="office-desk-project-${projectKey("m1", "/workspace/haloHive")}"`);
        expect(html).toContain("devbox");
        // no loose folders, machines or recent paths any more, and no save step
        expect(html).not.toContain('data-testid="office-desk-folder"');
        expect(html).not.toContain("office-desk-machine-");
        expect(html).not.toContain("office-desk-recent-");
        expect(html).not.toContain('data-testid="office-desk-save"');
        expect(html).not.toContain('data-testid="office-desk-no-projects"');
    });

    it("says to bookmark a project when there are none", () => {
        const desk: Item = { id: "desk-1", kind: "desk", col: 2, row: 3 };
        const html = renderToStaticMarkup(
            <MemoryRouter>
                <OfficeDeskPanel desk={desk} mode="view" onApply={vi.fn()} onClose={vi.fn()} />
            </MemoryRouter>,
        );
        expect(html).toContain('data-testid="office-desk-no-projects"');
    });

    it("marks the desk's project, shows who sits there and links a new session in that project", () => {
        account.settings = withProjectToggled({}, "m1", "/home/user/haloHive", 1);
        const key = projectKey("m1", "/home/user/haloHive");
        const desk: Item = { id: "desk-1", kind: "desk", col: 2, row: 3, project: key };
        const html = renderToStaticMarkup(
            <MemoryRouter>
                <OfficeDeskPanel
                    desk={desk}
                    mode="view"
                    seated={{ id: "s1", title: "Hive Feature", harness: "agy", working: true, needsYou: false }}
                    onApply={vi.fn()}
                    onClose={vi.fn()}
                />
            </MemoryRouter>,
        );
        expect(html).toMatch(new RegExp(`aria-checked="true"[^>]*data-testid="office-desk-project-${key}"`));
        expect(html).toContain('data-testid="office-desk-seated"');
        expect(html).toContain("Hive Feature");
        expect(html).toContain("/new?machine=m1&amp;folder=%2Fhome%2Fuser%2FhaloHive");
    });

    it("shows remove desk in edit mode", () => {
        const desk: Item = { id: "desk-1", kind: "desk", col: 2, row: 3 };
        const html = renderToStaticMarkup(
            <MemoryRouter>
                <OfficeDeskPanel desk={desk} mode="edit" onApply={vi.fn()} onRemove={vi.fn()} onClose={vi.fn()} />
            </MemoryRouter>,
        );
        expect(html).toContain('data-testid="office-desk-remove"');
        expect(html).toContain("Retro desk");
    });

    it("shows the specialty desk's own name, interchangeable chair picker, and missing-chair hint", () => {
        const desk: Item = { id: "analyst-1", kind: "analystDesk", col: 4, row: 10, chair: "throne" };
        const html = renderToStaticMarkup(
            <MemoryRouter>
                <OfficeDeskPanel desk={desk} mode="view" onApply={vi.fn()} onChair={vi.fn()} onClose={vi.fn()} />
            </MemoryRouter>,
        );
        expect(html).toContain("Data analyst desk");
        expect(html).toMatch(/aria-checked="true"[^>]*data-testid="office-desk-chair-throne"/);
        expect(html).toContain('data-testid="office-desk-chair-racing"');
        expect(html).toContain('data-testid="office-desk-chair-none"');

        const bare: Item = { id: "vid-1", kind: "videoDesk", col: 4, row: 10, chair: null };
        const bareHtml = renderToStaticMarkup(
            <MemoryRouter>
                <OfficeDeskPanel desk={bare} mode="edit" onApply={vi.fn()} onChair={vi.fn()} onClose={vi.fn()} />
            </MemoryRouter>,
        );
        expect(bareHtml).toContain("Video editing desk");
        expect(bareHtml).toMatch(/aria-checked="true"[^>]*data-testid="office-desk-chair-none"/);
        expect(bareHtml).toContain("Needs a chair before an agent can sit here.");
    });

    it("has an empty state to stay open with when nothing is selected", () => {
        const html = renderToStaticMarkup(<OfficeEmptyPanel onClose={vi.fn()} />);
        expect(html).toContain('data-testid="office-empty-panel"');
        expect(html).toContain("Click anything in the room to see it here.");
    });
});
