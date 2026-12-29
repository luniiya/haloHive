// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { chatWorkspacesApi, type ChatWorkspace, type ChatWorkspaceFile } from "@/api/chatWorkspaces";
import { ApiError } from "@/api/http";
import { ChatWorkspacesScreen } from "./ChatWorkspacesScreen";

vi.mock("@/api/chatWorkspaces", () => ({ chatWorkspacesApi: { list: vi.fn(), create: vi.fn(), files: vi.fn(), write: vi.fn(), remove: vi.fn() } }));

const ws = (slug: string, name: string) => ({ slug, name }) as ChatWorkspace;
const file = (path: string, content: string, hash = `h-${content}`) => ({ path, content, hash, size: content.length, updatedAt: 1 }) as ChatWorkspaceFile;

let el: HTMLDivElement;
let root: Root;
const mount = (path = "/chat/workspaces") =>
    act(async () => {
        root.render(
            <MemoryRouter initialEntries={[path]}>
                <Routes>
                    <Route path="/chat/workspaces" element={<ChatWorkspacesScreen />} />
                    <Route path="/chat/workspaces/:slug" element={<ChatWorkspacesScreen />} />
                </Routes>
            </MemoryRouter>,
        );
    });
const $ = (testId: string) => el.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
const click = (testId: string) => act(async () => $(testId)!.click());
const typeArea = (testId: string, value: string) =>
    act(() => {
        const input = $(testId) as HTMLTextAreaElement;
        Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(input, value);
        input.dispatchEvent(new Event("input", { bubbles: true }));
    });

beforeEach(() => {
    vi.resetAllMocks();
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    vi.mocked(chatWorkspacesApi.list).mockResolvedValue([ws("default", "Default"), ws("school", "School")]);
    vi.mocked(chatWorkspacesApi.files).mockImplementation(async (slug) => ({
        workspace: ws(slug, slug),
        files: [file("memory/user/tea.md", "---\nname: tea\ndescription: Likes green tea\n---\n"), file("memory/INDEX.md", "# Memory index\n"), file("AGENTS.md", "# Rules\n")],
    }));
    el = document.createElement("div");
    document.body.append(el);
    root = createRoot(el);
});
afterEach(() => {
    act(() => root.unmount());
    el.remove();
    vi.unstubAllGlobals();
});

const paths = () => [...el.querySelectorAll<HTMLElement>('[data-testid^="file-"]')].map((b) => b.dataset.testid);

it("lists the default workspace's instructions first, then the index and notes", async () => {
    await mount();
    expect(chatWorkspacesApi.files).toHaveBeenCalledWith("default");
    expect(paths()).toEqual(["file-AGENTS.md", "file-memory/INDEX.md", "file-memory/user/tea.md"]);
    expect(el.textContent).toContain("Likes green tea");
    expect($("workspace-default")?.getAttribute("aria-checked")).toBe("true");
    expect($("workspace-delete")).toBeNull();
});

it("saves an edit guarded by the hash it was loaded with", async () => {
    vi.mocked(chatWorkspacesApi.write).mockResolvedValue({ workspace: ws("default", "Default"), files: [{ path: "AGENTS.md", hash: "h2", updatedAt: 2 }] });
    await mount();
    await click("file-AGENTS.md");
    expect(($("file-editor") as HTMLTextAreaElement).value).toBe("# Rules\n");
    await typeArea("file-editor", "# Rules\nBe brief.\n");
    await click("file-save");
    expect(chatWorkspacesApi.write).toHaveBeenCalledWith("default", [{ path: "AGENTS.md", content: "# Rules\nBe brief.\n", baseHash: "h-# Rules\n" }]);
    expect($("file-editor")).toBeNull();
});

it("keeps the text when the file changed elsewhere and guards the next save with the new version", async () => {
    vi.mocked(chatWorkspacesApi.write).mockRejectedValueOnce(new ApiError(409, "conflict"));
    await mount();
    await click("file-AGENTS.md");
    vi.mocked(chatWorkspacesApi.files).mockResolvedValueOnce({ workspace: ws("default", "Default"), files: [file("AGENTS.md", "# Rules v2\n", "h-v2")] });
    await typeArea("file-editor", "mine");
    await click("file-save");
    expect($("file-conflict")).not.toBeNull();
    expect(($("file-editor") as HTMLTextAreaElement).value).toBe("mine");

    vi.mocked(chatWorkspacesApi.write).mockResolvedValueOnce({ workspace: ws("default", "Default"), files: [{ path: "AGENTS.md", hash: "h3", updatedAt: 3 }] });
    await click("file-save");
    expect(vi.mocked(chatWorkspacesApi.write).mock.calls[1]![1]).toEqual([{ path: "AGENTS.md", content: "mine", baseHash: "h-v2" }]);
});

it("deletes a workspace other than the default one after asking", async () => {
    vi.mocked(chatWorkspacesApi.remove).mockResolvedValue({ ok: true });
    await mount("/chat/workspaces/school");
    expect(chatWorkspacesApi.files).toHaveBeenCalledWith("school");
    expect($("workspace-school")?.getAttribute("aria-checked")).toBe("true");
    await click("workspace-delete");
    expect(chatWorkspacesApi.remove).not.toHaveBeenCalled();
    await click("workspace-delete-confirm");
    expect(chatWorkspacesApi.remove).toHaveBeenCalledWith("school");
    expect(chatWorkspacesApi.files).toHaveBeenLastCalledWith("default");
});
