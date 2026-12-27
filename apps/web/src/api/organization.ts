import { api } from "./http";

export type Envelope = { t: "plain"; v: unknown } | { t: "encrypted"; c: string };
export type OrgPin = { sessionId: string; sortKey: string | null; pinnedAt: number };
export type OrgFolder = { folderId: string; folderKey: string; parentFolderId: string | null; parentFolderKey: string | null; sortKey: string | null; display: Envelope | null; archivedAt: number | null; createdAt: number; updatedAt: number };
export type OrgTag = { tagId: string; tagKey: string; sortKey: string | null; display: Envelope | null; archivedAt: number | null; createdAt: number; updatedAt: number };
export type OrgSnapshot = {
    version: number;
    pins: OrgPin[];
    folders: OrgFolder[];
    folderAssignments: { sessionId: string; folderId: string }[];
    tags: OrgTag[];
    tagAssignments: { sessionId: string; tagIds: string[] }[];
};

const BASE = "/v2/session-organization";
const enc = encodeURIComponent;

/** Pins, folders and tags of the account's sessions (`/v2/session-organization`). */
export const organizationApi = {
    snapshot: () => api<{ snapshot: OrgSnapshot }>(`${BASE}?includeAllFolderAssignments=true&includeAllTagAssignments=true&includeLabels=false`),
    setPin: (sid: string, pinned: boolean) => api<{ pin: OrgPin | null }>(`${BASE}/pins/${enc(sid)}`, { method: "PUT", body: { pinned } }),
    saveFolder: (folderId: string, name: string) =>
        api<{ folder: OrgFolder }>(`${BASE}/folders`, { body: { folderId, folderKey: folderId, parentFolderId: null, parentFolderKey: null, sortKey: null, display: { t: "plain", v: { name } } } }),
    deleteFolder: (folderId: string) => api(`${BASE}/folders/${enc(folderId)}`, { method: "DELETE", body: { folderId } }),
    setFolder: (sid: string, folderId: string | null) => api(`${BASE}/folder-assignments/${enc(sid)}`, { method: "PUT", body: { folderId } }),
    saveTag: (tagId: string, label: string) => api<{ tag: OrgTag }>(`${BASE}/tags`, { body: { tagId, tagKey: tagId, sortKey: null, display: { t: "plain", v: { label } } } }),
    deleteTag: (tagId: string) => api(`${BASE}/tags/${enc(tagId)}`, { method: "DELETE", body: { tagId } }),
    setTags: (sid: string, tagIds: string[]) => api(`${BASE}/tag-assignments/${enc(sid)}`, { method: "PUT", body: { tagIds } }),
};
