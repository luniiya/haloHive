// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { sessionRpc } from "@/store/store";
import { WorkspacePanel } from "./WorkspacePanel";

vi.mock("@/store/store", () => ({ sessionRpc: vi.fn() }));
vi.mock("./RunsPanel", () => ({ RunsPanel: () => null }));
const rpc = vi.mocked(sessionRpc);
const host = document.createElement("div");
let root: ReturnType<typeof createRoot>;
const find = (id: string) => host.querySelector<HTMLElement>(`[data-testid="${id}"]`)!;
const click = async (el: HTMLElement) => {
    await act(async () => el.click());
};
const patch = "diff --git a/a b/a\n@@ -1 +1 @@\n-old\n+new";
beforeEach(async () => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    root = createRoot(host);
    const entries = Array.from({ length: 82 }, (_, i) => ({
        path: String(i),
        kind: "modified",
        stats: { includedAdded: 0, includedRemoved: 0, pendingAdded: 1, pendingRemoved: 1 },
    }));
    rpc.mockResolvedValueOnce({ snapshot: { repo: { isRepo: true }, branch: { head: "main" }, entries } }).mockResolvedValueOnce({
        entries: [{ sha: "abcdef123", shortSha: "abcdef1", authorName: "Example", subject: "Update", timestamp: 1000000000 }],
    });
    await act(async () => root.render(<WorkspacePanel sid="s" machineId="m" panel="git" root="/repo" agent={null} logPath={null} />));
});
afterEach(() => {
    act(() => root.unmount());
    vi.unstubAllGlobals();
    rpc.mockReset();
});

it("switches directly to history, navigates a single patch and dismisses the dialog", async () => {
    expect(find("git-changes").children).toHaveLength(82);
    await click(host.querySelectorAll<HTMLElement>(".git-switch button")[1]!);
    expect(find("git-changes")).toBeNull();
    expect(find("git-log").textContent).toContain("Example");
    rpc.mockResolvedValueOnce({ diff: "commit abc\n\n    Update\n\n    More info\n" + patch + "\ndiff --git a/b b/b\n@@ -0,0 +1 @@\n+second" });
    await click(find("commit-abcdef1"));
    const dialog = find("commit-dialog");
    expect(dialog.querySelector("details")?.textContent).toContain("More info");
    expect(find("diff").textContent).toContain("new");
    for (const key of ["ArrowDown", "ArrowUp"]) {
        act(() => {
            dialog.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
        });
        expect(find("diff").textContent).toContain(key === "ArrowDown" ? "second" : "new");
    }
    expect(rpc).toHaveBeenCalledTimes(3);
    act(() => {
        dialog.dispatchEvent(new Event("cancel"));
    });
    expect(find("commit-dialog")).toBeNull();
});

it("opens the selected change and ignores late responses after switching files", async () => {
    let finish!: (value: { diff: string }) => void;
    const slow = new Promise<{ diff: string }>((resolve) => {
        finish = resolve;
    });
    rpc.mockReturnValueOnce(slow).mockResolvedValueOnce({ diff: patch });
    await click(find("change-7"));
    expect(rpc).toHaveBeenLastCalledWith("m", "scm.diff.file", { cwd: "/repo", area: "both", path: "7" });
    await click(find("commit-files").querySelector("button")!);
    await act(async () => finish({ diff: patch + "\n+late" }));
    expect(find("diff").textContent).toContain("new");
    expect(find("diff").textContent).not.toContain("late");
    await click(find("dialog-close"));
    expect(find("commit-dialog")).toBeNull();
});

it("keeps the file list usable after a failed working-tree request", async () => {
    rpc.mockRejectedValueOnce(new Error("Diff unavailable")).mockResolvedValueOnce({ diff: patch });
    await click(find("change-1"));
    expect(find("commit-dialog").textContent).toContain("Diff unavailable");
    await click(find("commit-files").querySelector("button")!);
    expect(find("diff").textContent).toContain("new");
});
