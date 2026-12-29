import { describe, expect, it } from "vitest";
import { matchesQuery, orgIndex } from "./organizationModel";

import type { SessionRow } from "@/api/sessions";
import type { MachineInfo } from "./newSessionModel";
import { spawnParams } from "./newSessionModel";
import {
    chatDirectory,
    chatEmoji,
    withChatIcon,
    chatSpawnRequest,
    chatsShownWithSessions,
    codingSessions,
    isChatPath,
    isChatSession,
    newChatId,
    pickChatMachine,
    splitChats,
    withChatsShownWithSessions,
} from "./chatModel";

const row = (id: string, path?: string) => ({ id, metadata: path === undefined ? null : JSON.stringify({ path }) }) as SessionRow;

describe("isChatPath", () => {
    it("matches folders inside ~/.config/lmchattydata on any machine", () => {
        expect(isChatPath("/home/user/.config/lmchattydata/chat-1")).toBe(true);
        expect(isChatPath("~/.config/lmchattydata/chat-1")).toBe(true);
        expect(isChatPath("/Users/user/.config/lmchattydata/x/")).toBe(true);
        expect(isChatPath("C:\\Users\\user\\.config\\lmchattydata\\chat-1")).toBe(true);
    });

    it("leaves projects, the chat root itself and look-alikes out", () => {
        expect(isChatPath("/home/user/project")).toBe(false);
        expect(isChatPath("/home/user/.config/lmchattydata")).toBe(false);
        expect(isChatPath("/home/user/.config/lmchattydata-old/x")).toBe(false);
        expect(isChatPath("/home/user/x.config/lmchattydata/x")).toBe(false);
        expect(isChatPath("")).toBe(false);
        expect(isChatPath(null)).toBe(false);
    });
});

describe("isChatSession / splitChats", () => {
    it("reads the session's folder, bad metadata is coding", () => {
        expect(isChatSession(row("a", "/home/user/.config/lmchattydata/c"))).toBe(true);
        expect(isChatSession(row("b", "/home/user/app"))).toBe(false);
        expect(isChatSession(row("c"))).toBe(false);
        expect(isChatSession({ metadata: "{not json" })).toBe(false);
    });

    it("splits chats from coding sessions, keeping the order", () => {
        const rows = [row("1", "/p"), row("2", "/h/.config/lmchattydata/a"), row("3", "/q"), row("4", "~/.config/lmchattydata/b")];
        const { chats, coding } = splitChats(rows);
        expect(chats.map((r) => r.id)).toEqual(["2", "4"]);
        expect(coding.map((r) => r.id)).toEqual(["1", "3"]);
    });

    it("hides chats from the Sessions list and the Hive unless asked", () => {
        const rows = [row("1", "/p"), row("2", "/h/.config/lmchattydata/a")];
        expect(codingSessions(rows, false).map((r) => r.id)).toEqual(["1"]);
        expect(codingSessions(rows, true).map((r) => r.id)).toEqual(["1", "2"]);
    });
});

it("keeps chats apart by default, the setting brings them back", () => {
    expect(chatsShownWithSessions({})).toBe(false);
    expect(chatsShownWithSessions(withChatsShownWithSessions({ other: 1 }, true))).toBe(true);
    expect(withChatsShownWithSessions({ other: 1 }, false)).toEqual({ other: 1, halohiveChatsWithSessions: false });
});

describe("chat folders", () => {
    it("names a chat by its UTC start time plus a random tail", () => {
        const now = Date.UTC(2026, 11, 29, 14, 32, 5);
        expect(newChatId(now, () => 0)).toBe("chat-20261229-1432-0000");
        expect(newChatId(now, () => 0.5)).toMatch(/^chat-20261229-1432-[0-9a-z]{4}$/);
    });

    it("puts the folder under the machine's home, with its separator", () => {
        expect(chatDirectory("/home/user", "c1")).toBe("/home/user/.config/lmchattydata/c1");
        expect(chatDirectory("/home/user/", "c1")).toBe("/home/user/.config/lmchattydata/c1");
        expect(chatDirectory("C:\\Users\\user", "c1")).toBe("C:\\Users\\user\\.config\\lmchattydata\\c1");
        expect(isChatPath(chatDirectory("/home/user", "c1"))).toBe(true);
        expect(chatDirectory("/home/user", "c1", "default")).toBe("/home/user/.config/lmchattydata/c1");
        expect(chatDirectory("/home/user", "c1", "school")).toBe("/home/user/.config/lmchattydata/school/c1");
        expect(isChatPath(chatDirectory("/home/user", "c1", "school"))).toBe(true);
    });
});

describe("pickChatMachine", () => {
    const m = (id: string, online: boolean) => ({ id, host: id, platform: null, homeDir: "/h", cliVersion: null, online, activeAt: 0 }) as MachineInfo;

    it("prefers the last machine while it is online, else the first online one", () => {
        expect(pickChatMachine([m("a", true), m("b", true)], "b")?.id).toBe("b");
        expect(pickChatMachine([m("a", false), m("b", true)], "a")?.id).toBe("b");
        expect(pickChatMachine([m("a", false), m("b", false)], null)?.id).toBe("a");
        expect(pickChatMachine([], "a")).toBeNull();
    });
});

it("starts a chat in a fresh folder the daemon creates without asking", () => {
    const now = Date.UTC(2026, 11, 29, 9, 5);
    const req = chatSpawnRequest({ homeDir: "/home/user", agentId: "codex", modelId: "gpt-5", permissionMode: "default", now, nonce: "n1", rand: () => 0 });
    expect(req).toMatchObject({ directory: "/home/user/.config/lmchattydata/chat-20261229-0905-0000", agentId: "codex", modelId: "gpt-5", approveNewDirectory: true, firstInput: null, profile: null });
    expect(spawnParams(req)).toMatchObject({ type: "spawn-in-directory", approvedNewDirectoryCreation: true, directory: req.directory, backendTarget: { kind: "builtInAgent", agentId: "codex" } });
    const inWorkspace = chatSpawnRequest({ homeDir: "/home/user", workspace: "school", agentId: "codex", permissionMode: "default", now, nonce: "n2", rand: () => 0 });
    expect(inWorkspace.directory).toBe("/home/user/.config/lmchattydata/school/chat-20261229-0905-0000");
});

it("keeps imported chats searchable by workspace and out of coding sessions and the office", () => {
    const chat = {
        ...row("import"),
        metadata: JSON.stringify({
            kind: "chat", name: "Lesson", chatWorkspace: "teacher",
            path: "/home/user/.config/lmchattydata/abcd1234/Original",
        }),
    };
    const coding = row("code", "/home/user/project");
    expect(splitChats([coding, chat]).chats).toEqual([chat]);
    expect(codingSessions([coding, chat], false)).toEqual([coding]);
    expect(matchesQuery(chat, orgIndex(null), "lesson teacher")).toBe(true);
});

it("keeps one emoji grapheme and drops only the icon on reset", () => {
    expect(chatEmoji(" 👩🏽‍🚀🚀")).toBe("👩🏽‍🚀");
    expect(chatEmoji("🇫🇷")).toBe("🇫🇷");
    expect(chatEmoji("hello")).toBe("");
    expect(chatEmoji({})).toBe("");
    const original = { name: "Plans", pinned: true };
    const custom = withChatIcon(original, "☕");
    expect(custom.chatIcon).toBe("☕");
    expect(withChatIcon(custom, "")).toEqual(original);
    expect(custom.chatIcon).toBe("☕");
});
