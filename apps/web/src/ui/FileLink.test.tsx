// @vitest-environment jsdom
import { act, useState } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";

import { sessionRpc } from "@/store/store";
import { FileLinkContext, MarkdownText } from "./Transcript";
import { WorkspacePanel } from "./WorkspacePanel";

vi.mock("@/store/store", async (original) => ({ ...await original<typeof import("@/store/store")>(), sessionRpc: vi.fn() }));

function Chat() {
    const [file, open] = useState<string>();
    return (
        <FileLinkContext.Provider value={{ root: "/project", open }}>
            <MarkdownText text="[note](file:///project/sub/my%20note.md#L10-L20) [outside](file:///other/my%20note.md) [web](https://example.com)" />
            {file && <WorkspacePanel sid="s" root="/project" machineId="m" agent={null} logPath={null} panel="files" initialFile={file} />}
        </FileLinkContext.Provider>
    );
}

afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetAllMocks();
});

it("cancels file navigation, copies outside paths and reads local files in Files", async () => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    vi.mocked(sessionRpc).mockResolvedValue({ entries: [], content: btoa("hello") });
    const container = document.createElement("div");
    const root = createRoot(container);
    const click = async (index: number) => {
        const event = new MouseEvent("click", { bubbles: true, cancelable: true });
        await act(async () => { container.querySelectorAll("a")[index]!.dispatchEvent(event); });
        expect(event.defaultPrevented).toBe(true);
    };
    try {
        act(() => root.render(<Chat />));
        expect(container.querySelector('a[href="https://example.com"]')?.getAttribute("target")).toBe("_blank");
        await click(1);
        expect(writeText).toHaveBeenCalledWith("/other/my note.md");
        expect(container.querySelector('[role="status"]')?.textContent).toContain("Copied");
        expect(sessionRpc).not.toHaveBeenCalled();
        await click(0);
        expect(sessionRpc).toHaveBeenCalledWith("m", "readFile", { path: "/project/sub/my note.md" });
        expect(container.querySelector('[data-testid="panel-files"]')?.textContent).toContain("hello");
    } finally {
        act(() => root.unmount());
    }
});
