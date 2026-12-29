import { describe, expect, it } from "vitest";

import type { ChatWorkspace } from "@/api/chatWorkspaces";
import { noteDescription, orderWorkspaceFiles, pickWorkspace, workspaceSlugFromName } from "./chatWorkspacesModel";

const ws = (slug: string) => ({ slug, name: slug }) as ChatWorkspace;

describe("chat workspaces model", () => {
    it("derives the same slugs as the server", () => {
        expect(workspaceSlugFromName("Hair & Beauty")).toBe("hair-beauty");
        expect(workspaceSlugFromName("École")).toBe("ecole");
        expect(workspaceSlugFromName("???")).toBeNull();
    });

    it("starts new chats in the last workspace used while it exists", () => {
        expect(pickWorkspace([ws("default"), ws("school")], "school")).toBe("school");
        expect(pickWorkspace([ws("default")], "school")).toBe("default");
        expect(pickWorkspace([], null)).toBe("default");
    });

    it("lists instructions, then the index, then notes", () => {
        const order = orderWorkspaceFiles([{ path: "memory/z.md" }, { path: "memory/INDEX.md" }, { path: "CLAUDE.md" }, { path: "memory/a/b.md" }, { path: "AGENTS.md" }]);
        expect(order.map((f) => f.path)).toEqual(["AGENTS.md", "CLAUDE.md", "memory/INDEX.md", "memory/a/b.md", "memory/z.md"]);
    });

    it("reads a note's description from its frontmatter", () => {
        expect(noteDescription("---\nname: tea\ndescription: Likes green tea\ntype: fact\n---\nbody")).toBe("Likes green tea");
        expect(noteDescription("# no frontmatter\ndescription: nope")).toBeNull();
    });
});
