import { useSyncExternalStore } from "react";

import { automationsApi } from "@/api/automations";
import { authApi, type Account, type SetupStatus } from "@/api/auth";
import { ApiError, onUnauthorized, readToken, writeToken } from "@/api/http";
import { sessionsApi, type SessionRow } from "@/api/sessions";
import { usageApi } from "@/api/usage";
import { machinesApi, type MachineRow } from "@/api/machines";
import { organizationApi, type OrgSnapshot } from "@/api/organization";
import { connectUpdates, RpcCallError, type UpdatesConnection } from "@/api/socket";
import { ABORT_REASON, messageMeta, parseMeta, readControls } from "@/sessions/controlsModel";
import { decisionMethod, type PermissionDecision } from "@/sessions/permissionModel";
import { atLimit } from "@/sessions/usagePaceModel";
import { planMeters, subscriptionTiles, type PlanMeter, type SubscriptionTile } from "@/sessions/usageModel";
import { viewedCursor } from "@/sessions/inboxModel";
import { newOrgId, orgIndex, parseLabels } from "@/sessions/organizationModel";
import { directResult, linkRequest, type DirectCandidate, type DirectItem, type DirectLink, type DirectProvider } from "@/sessions/directModel";
import { applyMachineUpdate, encodeMachineBlob, withDisplayName } from "@/sessions/machinesModel";
import { decodeMachineBlob, detectedAgents, spawnOutcome, spawnParams, type SpawnOutcome, type SpawnRequest } from "@/sessions/newSessionModel";
import { claudeMessageExtras, spawnExtras } from "@/sessions/providerSettingsModel";
import { busyRequestedAction, terminalSpawnOptions } from "@/sessions/settingsModel";
import { currentAccountSettings } from "./accountSettings";
import { compacted } from "@/office/compactModel";
import { NO_LIVE, trackMessage, type OfficeLive } from "@/office/officeLiveModel";
import { addPuff, lastToolCall, type ToolPuff } from "@/office/particlesModel";
import { applyEphemeral, applyMachineEphemeral, applyUpdate, emptyTranscript, mergeServerPending, newestSeq, oldestSeq, type TranscriptState, type PendingSend, type SendProgress } from "./storeModel";
import { resumeError, type ResumePlan } from "@/sessions/resumeModel";
import { messageWithFiles } from "@/sessions/attachmentsModel";
import { compressImage } from "@/sessions/compressImage";
import { retryTransient } from "@/api/retryTransient";
import { uploadSessionFile } from "@/api/upload";
import { canFallBackToCommit, USER_MESSAGE_RPC } from "@/sessions/sendModel";
import { isUnavailable, MACHINE_STOP_RPC, permissionRejection, readMachineStop, readRunnerStop, RUNNER_STOP_RPC } from "@/sessions/stopModel";

export type AuthState =
    | { status: "loading" }
    | { status: "signed-out"; setup: SetupStatus }
    | { status: "signed-in"; account: Account };

export type State = {
    auth: AuthState;
    connected: boolean;
    sessions: Record<string, SessionRow>;
    sessionsLoaded: boolean;
    /** Recent compactions and tool calls per session, for the Hive's particles (live only, not persisted). */
    compactTimes: Record<string, number>;
    toolPuffs: Record<string, ToolPuff[]>;
    /** Agents messaging each other and what each is doing, for the Hive (live only). */
    officeLive: OfficeLive;
    transcripts: Record<string, TranscriptState>;
    /** Plan-limit meters by usage record id, with when we fetched them. */
    planUsage: Record<string, { meters: PlanMeter[]; loadedAt: number }>;
    /** The account's subscriptions and their limits (sidebar); null until loaded. */
    subscriptions: SubscriptionTile[] | null;
    machines: MachineRow[] | null;
    /** Pins, folders and tags; null until loaded (or when the server has no organization routes). */
    org: OrgSnapshot | null;
    /** How many automations exist; null until known. The nav shows Automations only when there are some. */
    automationCount: number | null;
    /** Sidebar tab, shared so the phone nav can switch it from any page. */
    sidebarTab: SidebarTab;
};

export type SidebarTab = "sessions" | "chats" | "projects";
const TAB_KEY = "halohive.sidebarTab";
const storedTab = (): SidebarTab => {
    try {
        const tab = localStorage.getItem(TAB_KEY);
        return tab === "projects" || tab === "chats" ? tab : "sessions";
    } catch {
        return "sessions";
    }
};

let state: State = { auth: { status: "loading" }, connected: false, sessions: {}, sessionsLoaded: false, compactTimes: {}, toolPuffs: {}, officeLive: NO_LIVE, transcripts: {}, planUsage: {}, subscriptions: null, machines: null, org: null, automationCount: null, sidebarTab: storedTab() };
const listeners = new Set<() => void>();

function set(patch: Partial<State> | ((s: State) => Partial<State>)) {
    const p = typeof patch === "function" ? patch(state) : patch;
    state = { ...state, ...p };
    listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
    listeners.add(l);
    return () => listeners.delete(l);
};

export function useStore<T>(select: (s: State) => T): T {
    return useSyncExternalStore(subscribe, () => select(state));
}

export const getState = () => state;

const patchTranscript = (sid: string, change: (t: TranscriptState) => TranscriptState) =>
    set((s) => ({ transcripts: { ...s.transcripts, [sid]: change(s.transcripts[sid] ?? emptyTranscript()) } }));

// ---- sessions ----

async function loadSessions() {
    const rows: SessionRow[] = [];
    let cursor: string | undefined;
    for (let page = 0; page < 20; page++) {
        const res = await sessionsApi.list(cursor);
        rows.push(...res.sessions);
        if (!res.hasNext || !res.nextCursor) break;
        cursor = res.nextCursor;
    }
    // keep archived sessions opened directly; the list leaves them out
    set((s) => ({
        sessions: { ...Object.fromEntries(Object.values(s.sessions).filter((r) => r.archivedAt != null).map((r) => [r.id, r])), ...Object.fromEntries(rows.map((r) => [r.id, r])) },
        sessionsLoaded: true,
    }));
}

async function fetchSession(id: string): Promise<SessionRow | undefined> {
    try {
        const { session } = await sessionsApi.get(id);
        set((s) => ({ sessions: { ...s.sessions, [id]: session } }));
        return session;
    } catch {
        return undefined; // gone or not ours
    }
}

// ---- transcripts ----

const PAGE = 200;

/** Loads one session the list left out (archived ones are not listed). */
export async function ensureSession(sid: string) {
    if (state.sessions[sid] || !state.sessionsLoaded) return;
    const res = await sessionsApi.get(sid);
    set((s) => (s.sessions[sid] ? {} : { sessions: { ...s.sessions, [sid]: res.session } }));
}

export async function openTranscript(sid: string) {
    void loadServerPending(sid);
    const current = state.transcripts[sid];
    if (current?.loaded) {
        void catchUp(sid);
        return;
    }
    const res = await sessionsApi.messages(sid, { limit: PAGE });
    patchTranscript(sid, (t) => ({
        ...t,
        loaded: true,
        messages: [...res.messages].sort((a, b) => a.seq - b.seq),
        hasOlder: Boolean(res.hasMore),
    }));
}

/** Shows messages still waiting in the server queue (the local pending list does not survive a reload). */
async function loadServerPending(sid: string) {
    const res = await sessionsApi.pending(sid).catch(() => null);
    if (res?.pending.length) patchTranscript(sid, (t) => ({ ...t, pending: mergeServerPending(t.pending, res.pending, t.messages) }));
}

/** Pulls messages newer than what we hold (after a reconnect). */
async function catchUp(sid: string) {
    const tr = state.transcripts[sid];
    if (!tr?.loaded) return;
    const after = newestSeq(tr.messages);
    if (after === undefined) return void (await reloadTranscript(sid));
    const res = await sessionsApi.messages(sid, { afterSeq: after, limit: 500 });
    if (res.messages.length === 0) return;
    for (const m of res.messages) applyBody({ t: "new-message", sid, message: m }, false);
    if (res.hasMore) await catchUp(sid);
}

async function reloadTranscript(sid: string) {
    patchTranscript(sid, (t) => ({ ...t, loaded: false }));
    await openTranscript(sid);
}

export async function loadOlder(sid: string) {
    const tr = state.transcripts[sid];
    if (!tr?.loaded || !tr.hasOlder || tr.loadingOlder) return;
    patchTranscript(sid, (t) => ({ ...t, loadingOlder: true }));
    try {
        const res = await sessionsApi.messages(sid, { beforeSeq: oldestSeq(tr.messages), limit: PAGE });
        patchTranscript(sid, (t) => {
            const seen = new Set(t.messages.map((m) => m.id));
            const older = res.messages.filter((m) => !seen.has(m.id));
            return {
                ...t,
                loadingOlder: false,
                hasOlder: Boolean(res.hasMore),
                messages: [...older, ...t.messages].sort((a, b) => a.seq - b.seq),
            };
        });
    } catch {
        patchTranscript(sid, (t) => ({ ...t, loadingOlder: false }));
    }
}

export async function sendMessage(sid: string, typed: string, before?: () => Promise<void>, files: readonly File[] = [], options?: { interrupt?: boolean }) {
    const chips = files.map((f) => ({ name: f.name, sizeBytes: f.size }));
    const progress: SendProgress = { remaining: files, uploaded: [], interrupt: options?.interrupt };
    const pending = { localId: crypto.randomUUID(), text: typed, createdAt: Date.now(), failed: false, sending: true, progress, ...(chips.length ? { files: chips } : {}) };
    patchTranscript(sid, (t) => ({ ...t, pending: [...t.pending, pending] }));
    return deliver(sid, pending, before);
}

function updatePending(sid: string, localId: string, changes: Partial<PendingSend>) {
    patchTranscript(sid, (t) => ({ ...t, pending: t.pending.map((p) => p.localId === localId ? { ...p, ...changes } : p) }));
}

export async function retryMessage(sid: string, localId: string, before?: () => Promise<void>) {
    const pending = state.transcripts[sid]?.pending.find((p) => p.localId === localId);
    if (!pending?.failed || pending.sending || !pending.progress) return;
    updatePending(sid, localId, { failed: false, error: undefined, sending: true });
    await deliver(sid, { ...pending, progress: pending.progress }, before);
}

async function deliver(sid: string, pending: PendingSend & { progress: SendProgress }, before?: () => Promise<void>) {
    let { localId } = pending;
    const { progress } = pending;
    const stillPending = () => state.transcripts[sid]?.pending.some((p) => p.localId === localId);
    try {
        // A blocked queue entry has a terminal outcome on the runner. Replace it only
        // after removing it from the queue. Transport failures always keep their ID.
        if (pending.notDelivered) {
            await retryTransient(() => sessionsApi.discardPending(sid, localId));
            if (!stillPending()) return;
            const replacement = crypto.randomUUID();
            updatePending(sid, localId, { localId: replacement, notDelivered: false });
            localId = replacement;
        }
        if (before && !(await fetchSession(sid))?.active) await before();
        if (progress.interrupt) {
            await abortSession(sid).catch(() => undefined);
            progress.interrupt = false;
        }
        while (progress.remaining.length) {
            const file = await compressImage(progress.remaining[0]!);
            const uploaded = await uploadSessionFile(async (method, params) => {
                if (!conn) throw new RpcCallError("offline", "offline");
                return conn.rpc(sid, method, params, 60_000);
            }, file, localId);
            progress.uploaded.push(uploaded);
            progress.remaining = progress.remaining.slice(1);
        }
        // The runner fingerprints the entire request, including the current controls.
        if (!progress.payload) {
            const withFiles = messageWithFiles(pending.text, progress.uploaded);
            const sessionMeta = parseMeta(state.sessions[sid]?.metadata);
            const settings = await currentAccountSettings().catch(() => ({}));
            const extras = sessionMeta.flavor === "claude" ? claudeMessageExtras(settings) : {};
            const meta = { ...extras, ...messageMeta(readControls(sessionMeta)), ...withFiles.meta };
            progress.payload = { text: withFiles.text, meta, requestedAction: busyRequestedAction(settings) };
        }
        const payload = progress.payload;
        if (!progress.useHttp && conn) {
            try {
                await retryTransient(async () => {
                    if (!stillPending()) return;
                    if (!conn) throw new RpcCallError("offline", "offline");
                    await conn.rpc(sid, USER_MESSAGE_RPC, { ...payload, localId }, 20_000);
                });
            } catch (e) {
                if (!canFallBackToCommit(e)) throw e;
                progress.useHttp = true;
            }
        } else {
            progress.useHttp = true;
        }
        if (progress.useHttp) {
            await retryTransient(async () => {
                if (stillPending()) await sessionsApi.sendText(sid, payload.text, localId, payload.meta);
            });
        }
        updatePending(sid, localId, { sending: false });
        // The socket echo settles the pending entry. If it was missed, catch up.
        setTimeout(() => {
            if (stillPending()) void catchUp(sid);
        }, 4000);
        return true;
    } catch (e) {
        updatePending(sid, localId, { sending: false, failed: true, error: e instanceof Error ? e.message : undefined });
        return false;
    }
}

export function dropPending(sid: string, localId: string) {
    // the server still holds an undelivered message; drop it there too so it never arrives late
    if (state.transcripts[sid]?.pending.some((p) => p.localId === localId && p.notDelivered)) void sessionsApi.discardPending(sid, localId).catch(() => undefined);
    patchTranscript(sid, (t) => ({ ...t, pending: t.pending.filter((p) => p.localId !== localId) }));
}

// ---- organization (pins, folders, tags) ----

export async function loadOrganization() {
    try {
        const { snapshot } = await organizationApi.snapshot();
        set({ org: snapshot });
    } catch {
        // older server or offline: the sidebar just shows no pins or folders
    }
}

/** Runs a change, then reloads the snapshot (the server keeps ids and order). */
async function orgChange(work: () => Promise<unknown>) {
    try {
        await work();
    } finally {
        await loadOrganization();
    }
}

export const setPinned = (sid: string, pinned: boolean) => orgChange(() => organizationApi.setPin(sid, pinned));
export const setSessionFolder = (sid: string, folderId: string | null) => orgChange(() => organizationApi.setFolder(sid, folderId));
export const renameFolder = (folderId: string, name: string) => orgChange(() => organizationApi.saveFolder(folderId, name.trim()));
export const deleteFolder = (folderId: string) => orgChange(() => organizationApi.deleteFolder(folderId));

/** Creates a folder and returns its id. */
export async function createFolder(name: string): Promise<string> {
    const id = newOrgId("folder");
    await orgChange(() => organizationApi.saveFolder(id, name.trim()));
    return id;
}

/** Sets a session's tags from labels, creating tags that don't exist yet (matched case-insensitively). */
export async function setSessionTagLabels(sid: string, text: string) {
    await orgChange(async () => {
        const idx = orgIndex(state.org);
        const ids: string[] = [];
        for (const label of parseLabels(text)) {
            const found = idx.tags.find((t) => t.label.toLowerCase() === label.toLowerCase());
            if (found) ids.push(found.id);
            else {
                const id = newOrgId("tag");
                await organizationApi.saveTag(id, label);
                ids.push(id);
            }
        }
        await organizationApi.setTags(sid, ids);
    });
}

// ---- socket ----

/** `live` is false for messages fetched after the fact (see `trackMessage`). */
function applyBody(body: Parameters<typeof applyUpdate>[1], live = true) {
    if ((body as { t?: unknown }).t === "update-machine") {
        const machines = applyMachineUpdate(state.machines, body as unknown as Record<string, unknown>);
        if (machines !== state.machines) set({ machines });
        return;
    }
    const out = applyUpdate({ sessions: state.sessions, transcripts: state.transcripts }, body);
    set({ sessions: out.sessions, transcripts: out.transcripts, ...officeEffects(body, live) });
    out.fetchSessions.forEach((id) => void fetchSession(id));
}

function officeEffects(body: Parameters<typeof applyUpdate>[1], live: boolean): Partial<State> {
    const puffs = state.toolPuffs;
    const b = body as { t?: unknown; sid?: unknown; message?: { id?: unknown; seq?: unknown; content?: unknown } };
    if (b.t !== "new-message" || typeof b.sid !== "string" || !b.message) return {};
    if (compacted(b.message.content)) return { compactTimes: { ...state.compactTimes, [b.sid]: Date.now() } };
    const msg = { id: String(b.message.id ?? ""), seq: Number(b.message.seq ?? 0), content: b.message.content };
    const officeLive = trackMessage(state.officeLive, b.sid, msg, Date.now(), live);
    const call = lastToolCall(msg.id, msg.seq, msg.content);
    if (!call) return { officeLive };
    const next = addPuff(puffs[b.sid], call, Date.now());
    return next === puffs[b.sid] ? { officeLive } : { officeLive, toolPuffs: { ...puffs, [b.sid]: next } };
}

let conn: UpdatesConnection | null = null;
let everConnected = false;

function startSocket(token: string) {
    conn?.close();
    everConnected = false;
    conn = connectUpdates(token, {
        onUpdate: (e) => applyBody(e.body),
        onEphemeral: (e) => {
            const sessions = applyEphemeral(state.sessions, e);
            if (sessions !== state.sessions) set({ sessions });
            const machines = applyMachineEphemeral(state.machines, e);
            if (machines !== state.machines) set({ machines });
        },
        onStatus: (connected) => {
            set({ connected });
            if (!connected) return;
            if (everConnected) {
                // Missed updates while offline: refresh the list and every open transcript.
                void loadSessions();
                void loadOrganization();
                Object.keys(state.transcripts).forEach((sid) => void catchUp(sid));
            }
            everConnected = true;
        },
    });
}

// ---- permissions ----

/** Sends an allow/deny/answers decision to the agent. The request leaves agentState once the agent settles it. */
export async function respondToPermission(sid: string, decision: PermissionDecision) {
    if (!conn) throw new RpcCallError("offline", "offline");
    const rejection = permissionRejection(await conn.rpc(sid, decisionMethod(decision), decision));
    if (rejection) throw new Error(rejection);
}

// ---- session controls ----

/**
 * Applies `change` to the session's metadata and writes it, re-reading and retrying when another
 * client wrote first. The row updates right away from the ack.
 */
export async function patchMetadata(sid: string, change: (meta: Record<string, unknown>) => Record<string, unknown>) {
    if (!conn) throw new RpcCallError("offline", "offline");
    let row = state.sessions[sid];
    if (!row) throw new Error("unknown session");
    let current = { metadata: row.metadata, version: row.metadataVersion };
    for (let attempt = 0; attempt < 5; attempt++) {
        const next = JSON.stringify(change(parseMeta(current.metadata)));
        const ack = await conn.updateMetadata(sid, next, current.version);
        if (ack.result === "success") {
            row = state.sessions[sid];
            if (row && row.metadataVersion <= ack.version)
                set((s) => ({ sessions: { ...s.sessions, [sid]: { ...row!, metadata: ack.metadata, metadataVersion: ack.version } } }));
            return;
        }
        if (ack.result !== "version-mismatch") throw new RpcCallError(ack.result, ack.result);
        current = { metadata: ack.metadata, version: ack.version };
    }
    throw new RpcCallError("conflict", "conflict");
}

let subscriptionsInFlight = false;
/** Loads every subscription's limits for the sidebar; failures keep what was shown. */
export async function loadSubscriptions() {
    if (subscriptionsInFlight) return;
    subscriptionsInFlight = true;
    try {
        const res = await usageApi.list();
        set({ subscriptions: subscriptionTiles(res.records) });
    } catch {
        // older server or offline: the sidebar keeps its last tiles
    } finally {
        subscriptionsInFlight = false;
    }
}

const planInFlight = new Set<string>();

/** Loads plan-limit meters for these records unless we already hold a copy at least as new as `updatedAt`. */
export async function loadPlanUsage(ids: readonly string[], updatedAt: number) {
    await Promise.all(
        ids.map(async (id) => {
            const have = state.planUsage[id];
            if ((have && have.loadedAt >= updatedAt) || planInFlight.has(id)) return;
            planInFlight.add(id);
            try {
                const res = await usageApi.get(id);
                const meters = planMeters(res.content?.v);
                // The composer can learn about exhaustion or recovery before the sidebar polls.
                const now = Date.now();
                const tile = state.subscriptions?.find((item) => item.id === id);
                const exhausted = meters.some((m) => atLimit(m, now));
                if (exhausted !== Boolean(tile?.meters.some((m) => atLimit(m, now)))) void loadSubscriptions();
                set((s) => ({ planUsage: { ...s.planUsage, [id]: { meters, loadedAt: Math.max(Date.now(), updatedAt) } } }));
            } catch {
                // no plan data for this account; the ring stays hidden
            } finally {
                planInFlight.delete(id);
            }
        }),
    );
}

/** Interrupts the agent's current turn. */
// ---- machines and new sessions ----

export function setSidebarTab(sidebarTab: SidebarTab) {
    localStorage.setItem(TAB_KEY, sidebarTab);
    set({ sidebarTab });
}

export function setAutomationCount(automationCount: number) {
    set({ automationCount });
}

export async function loadAutomationCount() {
    set({ automationCount: (await automationsApi.list()).length });
}

export async function loadMachines() {
    const machines = await machinesApi.list();
    set({ machines });
}

/** Renames a machine; an empty name goes back to its host name. Retries on a version race. */
export async function renameMachine(machineId: string, name: string) {
    if (!conn) throw new RpcCallError("offline", "offline");
    for (let attempt = 0; attempt < 3; attempt++) {
        const row = state.machines?.find((m) => m.id === machineId);
        if (!row) throw new Error("machine not found");
        const metadata = encodeMachineBlob(withDisplayName(decodeMachineBlob(row.metadata), name));
        const ack = await conn.updateMachineMetadata(machineId, metadata, row.metadataVersion);
        if (!("version" in ack)) throw new Error(ack.result);
        const stored = ack.result === "success" ? metadata : ack.metadata;
        const version = ack.version;
        set((s) => ({ machines: s.machines?.map((m) => (m.id === machineId ? { ...m, metadata: stored, metadataVersion: version } : m)) ?? null }));
        if (ack.result === "success") return;
    }
    throw new Error("version-mismatch");
}

/** Asks the daemon to shut down. The machine goes offline once it does. */
export async function stopDaemon(machineId: string) {
    if (!conn) throw new RpcCallError("offline", "offline");
    await conn.rpc(machineId, "stop-daemon", {}, 15_000);
}

/** Removes the machine from the account. */
export async function removeMachine(machineId: string) {
    await machinesApi.revoke(machineId);
    set((s) => ({ machines: s.machines?.filter((m) => m.id !== machineId) ?? null }));
}

/** Agent CLIs installed on the machine. Empty when the daemon can't tell. */
export async function detectAgents(machineId: string): Promise<string[]> {
    if (!conn) return [];
    try {
        return detectedAgents(await conn.rpc(machineId, "capabilities.detect", { checklistId: "new-session" }, 8_000));
    } catch {
        return [];
    }
}

/** Asks the machine's daemon to start an agent in a folder. */
export async function spawnSession(machineId: string, request: SpawnRequest): Promise<SpawnOutcome> {
    if (!conn) throw new RpcCallError("offline", "offline");
    const settings = await currentAccountSettings();
    const terminal = request.terminal !== undefined ? request.terminal : terminalSpawnOptions(settings, machineId);
    const params = { ...spawnExtras(settings, request.agentId), ...spawnParams({ ...request, terminal }) };
    return spawnOutcome(await conn.rpc(machineId, "spawn-happy-session", params, 90_000));
}

/** Starts the agent again on an inactive session, restoring its context. Throws with the daemon's message. */
export async function resumeSession(plan: Extract<ResumePlan, { kind: "resumable" }>) {
    // the terminal host comes from the settings now, as when starting a session
    const terminal = terminalSpawnOptions(await currentAccountSettings(), plan.machineId);
    const err = resumeError(await machineCall(plan.machineId, "spawn-happy-session", terminal ? { ...plan.params, terminal } : plan.params, 90_000));
    if (err !== null) throw new Error(err);
}

/** Calls a machine RPC (daemon method). */
export async function machineCall<T = unknown>(machineId: string, method: string, params: unknown, timeoutMs = 20_000): Promise<T> {
    if (!conn) throw new RpcCallError("offline", "offline");
    return (await conn.rpc(machineId, method, params, timeoutMs)) as T;
}

// ---- direct sessions (provider sessions that live on a machine) ----

export async function directCandidates(machineId: string, provider: DirectProvider, opts: { search?: string; cursor?: string } = {}) {
    const r = await machineCall(machineId, "daemon.directSessions.candidates.list", {
        machineId,
        providerId: provider.id,
        source: provider.source,
        limit: 50,
        ...(opts.cursor ? { cursor: opts.cursor } : {}),
        ...(opts.search?.trim() ? { searchTerm: opts.search.trim(), searchMode: "fast" } : {}),
    }, 30_000);
    return directResult<{ candidates: DirectCandidate[]; nextCursor?: string | null }>(r);
}

/** Links a provider session to a haloHive session (made once, reused after) and returns its id. */
export async function linkDirect(machineId: string, provider: DirectProvider, c: DirectCandidate): Promise<string> {
    const r = directResult<{ sessionId: string }>(await machineCall(machineId, "daemon.directSessions.link.ensure", linkRequest(machineId, provider, c), 30_000));
    await ensureSession(r.sessionId).catch(() => undefined);
    return r.sessionId;
}

const linkParams = (l: DirectLink) => ({ machineId: l.machineId, providerId: l.providerId, remoteSessionId: l.remoteSessionId, source: l.source });

export type DirectPage = { items: DirectItem[]; nextCursor?: string | null; tailCursor?: string | null; hasMore?: boolean };

/** Newest page without a cursor; older pages with the previous page's nextCursor. */
export const directPage = async (l: DirectLink, cursor?: string) =>
    directResult<DirectPage>(await machineCall(l.machineId, "daemon.directSessions.transcript.page", { ...linkParams(l), direction: "older", maxItems: 200, ...(cursor ? { cursor } : {}) }, 30_000));

export const directReadAfter = async (l: DirectLink, cursor: string) =>
    directResult<{ items: DirectItem[]; nextCursor?: string | null }>(await machineCall(l.machineId, "daemon.directSessions.transcript.readAfter", { ...linkParams(l), cursor, maxItems: 500 }, 20_000));

export const directStatus = async (sid: string, l: DirectLink) =>
    directResult<{ activity: string; runnerActive: boolean; canTakeOverDirect: boolean; canForceStop: boolean }>(
        await machineCall(l.machineId, "daemon.directSessions.status.get", { ...linkParams(l), sessionId: sid }, 15_000),
    );

/** Starts a haloHive runner on the provider session, so messages can be sent from here. */
export async function takeOverDirect(sid: string, l: DirectLink, forceStop: boolean) {
    directResult(await machineCall(l.machineId, "daemon.directSessions.takeover", { machineId: l.machineId, sessionId: sid, ...(forceStop ? { forceStop: true } : {}) }, 90_000));
}

/** Ends the agent process (the runner exits); the session goes offline. */
/** Stops through the supervising daemon first, then asks the runner itself (see stopModel). */
export async function stopSession(sid: string) {
    if (!conn) throw new RpcCallError("offline", "offline");
    const machineId = parseMeta(state.sessions[sid]?.metadata).machineId;
    if (typeof machineId === "string" && machineId) {
        let outcome;
        try {
            outcome = readMachineStop(await conn.rpc(machineId, MACHINE_STOP_RPC, { sessionId: sid }, 20_000, sid));
        } catch (e) {
            if (!isUnavailable(e)) throw e;
            outcome = "fallback" as const;
        }
        if (outcome === "stopped" || outcome === "requested") return;
        if (typeof outcome === "object") throw new Error(outcome.failed);
    }
    const failed = readRunnerStop(await conn.rpc(sid, RUNNER_STOP_RPC, {}));
    if (failed) throw new Error(failed);
}

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
const setArchivedAt = (sid: string, archivedAt: number | null) =>
    set((s) => {
        const row = s.sessions[sid];
        return row ? { sessions: { ...s.sessions, [sid]: { ...row, archivedAt } } } : {};
    });

/** Archives the session, stopping it first when it still runs (the server refuses running ones). */
export async function archiveSession(sid: string) {
    if (state.sessions[sid]?.active) await stopSession(sid);
    for (let attempt = 0; ; attempt++) {
        try {
            const res = await sessionsApi.archive(sid);
            setArchivedAt(sid, res.archivedAt);
            return;
        } catch (e) {
            // the runner takes a moment to report that it exited
            if (!(e instanceof ApiError && e.code === "session-active") || attempt >= 15) throw e;
            await pause(700);
        }
    }
}

export async function unarchiveSession(sid: string) {
    await sessionsApi.unarchive(sid);
    setArchivedAt(sid, null);
}

// ---- read state ----

function setViewedSeq(sid: string, seq: number | null) {
    set((s) => {
        const row = s.sessions[sid];
        if (!row || row.lastViewedSessionSeq === seq) return {};
        return { sessions: { ...s.sessions, [sid]: { ...row, lastViewedSessionSeq: seq } } };
    });
}

/** Called while a session is on screen: everything up to its current seq counts as seen. */
export async function markViewed(sid: string) {
    const row = state.sessions[sid];
    const seq = row ? viewedCursor(row) : null;
    if (seq === null || !conn) return;
    setViewedSeq(sid, seq);
    try {
        const ack = await conn.updateReadCursor(sid, seq);
        if (ack.result === "success" && typeof ack.lastViewedSessionSeq === "number") setViewedSeq(sid, Math.max(seq, ack.lastViewedSessionSeq));
    } catch {
        // the local cursor stands; the next view publishes again
    }
}

/** Marks sessions read (or one unread) through the REST route, which also clears push badges. */
export async function setReadState(sids: readonly string[], readState: "read" | "unread") {
    await Promise.all(
        sids.map(async (sid) => {
            const res = await sessionsApi.setReadState(sid, readState);
            setViewedSeq(sid, res.lastViewedSessionSeq);
        }),
    );
}

/** Deletes the session and its messages for good. */
export async function deleteSession(sid: string) {
    await sessionsApi.remove(sid);
    set((s) => {
        const { [sid]: _row, ...sessions } = s.sessions;
        const { [sid]: _tr, ...transcripts } = s.transcripts;
        return { sessions, transcripts };
    });
}

export async function abortSession(sid: string) {
    if (!conn) throw new RpcCallError("offline", "offline");
    await conn.rpc(sid, "abort", { reason: ABORT_REASON });
}

// ---- auth ----

async function signedIn(account: Account) {
    set({ auth: { status: "signed-in", account } });
    const token = readToken();
    if (token) startSocket(token);
    await Promise.all([loadSessions(), loadOrganization()]);
}

async function signedOut() {
    conn?.close();
    conn = null;
    writeToken(null);
    set({ sessions: {}, compactTimes: {}, toolPuffs: {}, officeLive: NO_LIVE, transcripts: {}, planUsage: {}, subscriptions: null, machines: null, org: null, sessionsLoaded: false, connected: false, auth: { status: "loading" } });
    try {
        const setup = await authApi.setupStatus();
        set({ auth: { status: "signed-out", setup } });
    } catch {
        set({ auth: { status: "signed-out", setup: { needsSetup: false, registration: "closed" } } });
    }
}

onUnauthorized(() => void signedOut());

export async function boot() {
    if (!readToken()) return signedOut();
    try {
        const me = await authApi.me();
        await signedIn(me);
    } catch (e) {
        if (e instanceof ApiError && e.status === 401) return; // onUnauthorized handles it
        // Server unreachable: keep the token and retry soon.
        setTimeout(() => void boot(), 3000);
    }
}

export async function authenticate(mode: "setup" | "login" | "register", username: string, password: string) {
    const res = await authApi[mode](username, password);
    writeToken(res.token);
    await signedIn(res.account);
}

/** The account changed (profile edit): keep the signed-in copy current. */
export function setAccount(account: Account) {
    set((s) => (s.auth.status === "signed-in" ? { auth: { status: "signed-in", account } } : {}));
}

export async function signOut() {
    try {
        await authApi.logout();
    } catch {
        // token may already be gone
    }
    await signedOut();
}

// ---- session workspace (files, git) ----

/**
 * Calls an RPC whose handler answers `{success:false, error}` on failure; that becomes a thrown error.
 * `scope` is a session id for what the session process owns (execution runs) or the machine id for
 * files, git and logs: the CLI registers those on the machine only, with absolute paths.
 */
export async function sessionRpc<T>(scope: string, method: string, params: unknown, timeoutMs = 20_000): Promise<T> {
    if (!conn) throw new RpcCallError("offline", "offline");
    const r = (await conn.rpc(scope, method, params, timeoutMs)) as { success?: unknown; error?: unknown; errorCode?: unknown } | null;
    if (r && r.success === false) throw new RpcCallError(typeof r.error === "string" ? r.error : "failed", typeof r.errorCode === "string" ? r.errorCode : undefined);
    return r as T;
}
