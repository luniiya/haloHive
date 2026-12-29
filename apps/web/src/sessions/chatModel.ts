/**
 * Chats: casual agent sessions kept apart from coding work. A chat is a normal session that runs in
 * its own folder under `<home>/.config/lmchattydata/`, so the folder alone tells them apart: nothing
 * extra is stored on the server.
 */

import type { SessionRow } from "@/api/sessions";
import type { AccountSettings } from "@/api/settings";
import { DEFAULT_WORKSPACE } from "./chatWorkspacesModel";
import type { PermissionMode } from "./controlsModel";
import type { MachineInfo, SpawnRequest } from "./newSessionModel";

export const CHAT_DIR = ".config/lmchattydata";

const SHOW_KEY = "halohiveChatsWithSessions";

/** True for a folder inside the chat folder (`~/…`, an absolute path, or a Windows path). */
export function isChatPath(path: string | null | undefined): boolean {
    if (!path) return false;
    const p = path.replace(/\\/g, "/");
    return p.startsWith(`~/${CHAT_DIR}/`) || p.includes(`/${CHAT_DIR}/`);
}

const pathOf = (raw: string | null | undefined): string | null => {
    if (!raw) return null;
    try {
        const v = JSON.parse(raw) as unknown;
        const path = v && typeof v === "object" ? (v as Record<string, unknown>).path : null;
        return typeof path === "string" ? path : null;
    } catch {
        return null;
    }
};

export const isChatSession = (row: Pick<SessionRow, "metadata">) => isChatPath(pathOf(row.metadata));

/** Chats and coding sessions, each in the order given. */
export function splitChats<T extends Pick<SessionRow, "metadata">>(rows: readonly T[]): { chats: T[]; coding: T[] } {
    const chats: T[] = [];
    const coding: T[] = [];
    for (const r of rows) (isChatSession(r) ? chats : coding).push(r);
    return { chats, coding };
}

/** Chats stay out of the Sessions list and the Hive unless the owner turns this on. */
export const chatsShownWithSessions = (s: AccountSettings) => s[SHOW_KEY] === true;
export const withChatsShownWithSessions = (s: AccountSettings, on: boolean): AccountSettings => ({ ...s, [SHOW_KEY]: on });

/** What the Sessions list (and the Hive) show: coding sessions, plus chats when the owner asked for them. */
export const codingSessions = <T extends Pick<SessionRow, "metadata">>(rows: readonly T[], withChats: boolean): T[] =>
    withChats ? [...rows] : splitChats(rows).coding;

const pad = (n: number) => String(n).padStart(2, "0");

/** A readable, unique folder name: `chat-20261229-1432-k3f9` (UTC). It is also the title until the chat gets one. */
export function newChatId(now: number, rand: () => number = Math.random): string {
    const d = new Date(now);
    const day = `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}`;
    const time = `${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}`;
    const tail = Math.floor(rand() * 36 ** 4).toString(36).padStart(4, "0");
    return `chat-${day}-${time}-${tail}`;
}

/**
 * The chat's folder on a machine; the daemon creates it (and its parents) when the chat starts. Chats of the default
 * workspace sit right in the chat folder, others one level down in `<workspace>/`; the daemon links the workspace's
 * shared files into it.
 */
export function chatDirectory(homeDir: string, id: string, workspace: string = DEFAULT_WORKSPACE): string {
    const windows = !homeDir.includes("/") && homeDir.includes("\\");
    const sep = windows ? "\\" : "/";
    const home = homeDir.replace(/[\\/]+$/, "");
    const ws = workspace === DEFAULT_WORKSPACE ? [] : [workspace];
    return [home, ...CHAT_DIR.split("/"), ...ws, id].join(sep);
}

/** The machine a new chat starts on: the last one used if it is online, else the first online one, else the first. */
export function pickChatMachine(machines: readonly MachineInfo[], lastId: string | null | undefined): MachineInfo | null {
    return machines.find((m) => m.id === lastId && m.online) ?? machines.find((m) => m.online) ?? machines[0] ?? null;
}

export type ChatStart = {
    homeDir: string;
    /** Workspace slug; the default workspace when left out. */
    workspace?: string;
    agentId: string;
    modelId?: string | null;
    permissionMode: PermissionMode;
    profile?: SpawnRequest["profile"];
    now: number;
    nonce: string;
    rand?: () => number;
};

/** The spawn for a new chat: its own fresh folder, created without asking, no first message. */
export function chatSpawnRequest(c: ChatStart): SpawnRequest {
    return {
        directory: chatDirectory(c.homeDir, newChatId(c.now, c.rand), c.workspace),
        agentId: c.agentId,
        modelId: c.modelId ?? null,
        permissionMode: c.permissionMode,
        approveNewDirectory: true,
        nonce: c.nonce,
        firstInput: null,
        now: c.now,
        profile: c.profile ?? null,
    };
}

const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });

export function chatEmoji(value: unknown): string {
    if (typeof value !== "string" || value.length > 64) return "";
    const first = graphemes.segment(value.trim()).containing(0)?.segment ?? "";
    return /^(?:\p{Extended_Pictographic}|\p{Regional_Indicator}{2}|[0-9#*]\uFE0F?\u20E3)/u.test(first) ? first : "";
}

export function withChatIcon(meta: Record<string, unknown>, icon: string) {
    const next = { ...meta };
    const emoji = chatEmoji(icon);
    if (emoji) next.chatIcon = emoji;
    else delete next.chatIcon;
    return next;
}
