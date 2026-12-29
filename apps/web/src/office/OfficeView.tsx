// The Hive: a little pixel office where every agent at work sits at a desk. Purely a view of the live sessions,
// plus an edit mode where the owner lays the office out (floors, walls, furniture, desks per project).

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { useNavigate, useSearchParams } from "react-router";

import { sessionsApi, type SessionRow } from "@/api/sessions";
import { t } from "@/i18n";
import { chatsShownWithSessions, isChatSession } from "@/sessions/chatModel";
import { machineList } from "@/sessions/newSessionModel";
import { orgIndex } from "@/sessions/organizationModel";
import { sessionModel } from "@/sessions/controlsModel";
import { sessionProjectKey } from "@/sessions/projectsModel";
import { activityAt, parseMetadata, quietSince, sessionStatus, sessionTitle } from "@/sessions/sessionModel";
import { usageSignals } from "@/sessions/usagePaceModel";
import { useAccountSettings } from "@/store/accountSettings";
import { getState, loadMachines, useStore } from "@/store/store";
import { onThemeChange } from "@/theme";
import { agentMarkId } from "@/ui/AgentMark";
import { IconPencil } from "@/ui/icons";
import { Dialog } from "@/ui/Dialog";
import { PHONE, useMediaQuery } from "@/ui/useMediaQuery";
import { loadPool, poolSignature, savePool } from "./agentPool";
import { accessoryPixels, drawAccessory, inBed, outlinedHead, outlineOf, riseOver, seenHead } from "./accessoryArt";
import { accessoryOf, outfit, previewAccessory, rerollAccessory, toggleAccessory } from "./accessoryModel";
import { atDesk, type Activity } from "./activityModel";
import { BEAT_MS, beatOf, goalsAt, replay, walk } from "./lifeModel";
import { counterEdges } from "./counterModel";
import { CHAT_MS, conversation, lineAt, topicFor, type Speaker } from "./chatterModel";
import { frameAt, pixels, showAt } from "./shenanigansModel";
import { compactAt } from "./compactModel";
import { toasterLine } from "./toasterTalk";
import { antic, drawCarried, drawHeld, drawServed } from "./held";
import { COLLECTIBLE_ART, COLLECTIBLE_INK } from "./inventoryArt";
import { bagKey, ensureBags, finishedTurns, pickUp, servedItem, toggleHeld, turnItem, visitItem, type Bags, type Collectible, type Owner, type Trigger } from "./inventoryModel";
import { useInventory } from "./useInventory";
import { seasonPiece } from "./centerpiece";
import { drawAuras, drawLights, lightsOf } from "./lightsModel";
import { drawAlarm, drawBeacon, drawGauge, drawMotes, drawRedAlert } from "./quotaArt";
import { CALM, previewQuota, quotaLights, quotaSpots, type QuotaMood } from "./quotaModel";
import { drawGarlands, drawHat, NIGHT_SHADE } from "./seasonArt";
import { hatFor, previewSeason, seasonFor } from "./seasonModel";
import { dimSprite } from "./styles/night";
import type { ItemSprite } from "./styles/types";
import { agentMood } from "./agentCardModel";
import { AgentPanel } from "./AgentPanel";
import { IDLE_LEAVE_MS, assignAgents, bubbleOf, departureAt, deskReleaseAt, lookOf, parseAgents, toOfficeSessions, type Agent, type BubbleKind, type OfficeSession } from "./agentsModel";
import { bubbleLabel, loadBubbleFont, measureBubbleText } from "./bubbleFontModel";
import { BODY, coverOf, focusOn, focusTarget, stepFocus, unfocus, type Focus } from "./cameraFocusModel";
import { clampCam, fitCam, type Cam, type Cover, type View } from "./cameraModel";
import { dismissalKey, parseDismissals, remainingDismissals } from "./dismissalModel";
import { modelFamily, waifuFamily } from "./waifuModel";
import { WAIFU_SPRITES, chibiFor, resolveChibiFlavor, type Facing, type Pose } from "./chibis";
import { activityIcon, drawFlight } from "./flightArt";
import { flightEnds, flightPhase, REACTION, type Pt } from "./messageFlightModel";
import { badgeAt, type OfficeLive } from "./officeLiveModel";
import { PUFF_MS, puffAt, wroteRecently, zzzAt, type ToolPuff } from "./particlesModel";
import { bedSpot, lieOn, roomFor, tuckIn } from "./cozySleep";
import { breathAt, isAsleep } from "./sleepModel";
import { deskAtTile, deskTagText } from "./deskConfigModel";
import { canRemoveItem, counterAt, escapeStep, fits, itemAtPoint, itemsOn, lineTiles, moveItem, paintTile, placeItem, problemsOf, reframe, RISE, removeItem, rowAt, canRotate, rotateItem, setCounterFinish, setDeskChair, setDeskProject, setEntryDoor } from "./editorModel";
import { OfficeDeskPanel, OfficeEmptyPanel } from "./OfficeDeskPanel";
import { OfficeDoorPanel } from "./OfficeDoorPanel";
import { OfficeItemPanel } from "./OfficeItemPanel";
import { OfficeEditBar, type Tool } from "./OfficeEditBar";
import { blockedGrid, doorFloorPoint, entryDoor, FLOOR_WORK, FOOTPRINT, isDeskKind, isDoorKind, isFloorTile, itemBottom, layerOf, placedChair, seatsOf, sizeOf, TILE, tileAt, VOID, WALL, wallRises, type ChairKind, type CounterFinish, type Item, type ItemKind, type Layout, standsOn } from "./officeModel";
import { officeLayout, withOfficeLayout, withOfficeStyle } from "./officeSettingsModel";
import { OUTSIDE_VIEW_PAD } from "./outsideModel";
import { OutsideRenderer } from "./outsideRender";
import { punchHoles, type Hole } from "./glass";
import { paintTiles, standsUp, type Hold } from "./roomPaint";
import { localHours } from "./skyModel";
import { chibiSpriteMap, mapSprite, type Sprite } from "./paint";
import { officeFor, useOfficePacks } from "./packs";
import type { DeskActivity, Scheme, StyleKit } from "./styles/types";
import { officeFrame } from "./framePace";
import { stayOf } from "./stayModel";
import { agentAtPoint, clientToTile, type AgentBounds } from "./officeHitModel";
import { useZoomPan, type LiveCam } from "./useZoomPan";
import { retarget, shouldElevatorOpen, stepElevatorOpen, type Walker } from "./walkModel";

const FIRED_KEY = "halohive.office.dismissals";
const AGENTS_KEY = "halohive.office.agents";

const readScheme = (): Scheme => (document.documentElement.dataset.theme === "dark" ? "dark" : "light");

function useScheme(): Scheme {
    const [scheme, setScheme] = useState(readScheme);
    useEffect(() => onThemeChange(() => setScheme(readScheme())), []);
    return scheme;
}

/** The live sessions as the office sees them. */
function useOfficeSessions(publicSessions?: readonly OfficeSession[]): OfficeSession[] {
    const sessions = useStore((s) => s.sessions);
    const [archived, setArchived] = useState<SessionRow[]>([]);
    const isPublic = !!publicSessions;
    useEffect(() => {
        if (isPublic) return;
        let cancelled = false;
        async function loadHistory() {
            const cutoff = Date.now() - IDLE_LEAVE_MS;
            const rows = new Map<string, SessionRow>();
            let cursor: string | undefined;
            while (!cancelled) {
                const page = await sessionsApi.archived(cursor);
                for (const row of page.sessions) {
                    if (quietSince(row) > cutoff && !isChatSession(row)) rows.set(row.id, { ...row, active: false });
                }
                // The archive is ordered by meaningful activity, newest first.
                if (!page.hasNext || !page.nextCursor || !page.sessions.length || activityAt(page.sessions.at(-1)!) <= cutoff) break;
                cursor = page.nextCursor;
            }
            if (!cancelled) setArchived([...rows.values()]);
        }
        // Live sessions and the saved pool still work if the archive is unavailable.
        void loadHistory().catch(() => undefined);
        return () => { cancelled = true; };
    }, [isPublic]);
    const org = useStore((s) => s.org);
    const pinned = useMemo(() => orgIndex(org).pinned, [org]);
    const { settings } = useAccountSettings(!publicSessions);
    const withChats = !!settings && chatsShownWithSessions(settings);
    return useMemo(
        () =>
            publicSessions ? [...publicSessions] : toOfficeSessions(
                [...Object.values(sessions), ...archived.filter((row) => !sessions[row.id])].map((row) => {
                    const meta = parseMetadata(row.metadata);
                    const harness = agentMarkId(meta.flavor) ?? modelFamily(meta.flavor ?? "") ?? null;
                    return { id: row.id, createdAt: row.createdAt, status: sessionStatus(row), harness, look: resolveChibiFlavor(harness, sessionModel(meta).modelId), project: sessionProjectKey(row), title: sessionTitle(meta), archived: row.archivedAt != null, pinned: pinned.has(row.id), quietSince: quietSince(row), chat: isChatSession(row) };
                }),
                withChats,
            ),
        [sessions, archived, publicSessions, pinned, withChats],
    );
}

/** What the plans are like right now. A visitor never learns the owner's. `?quota=` shows a state to look at it. */
function useQuotaMood(publicView: boolean, now: number): QuotaMood {
    const tiles = useStore((s) => s.subscriptions);
    const rows = useStore((s) => s.sessions);
    const [asked] = useState(() => previewQuota(window.location.search));
    const { exhausted, underused7d } = useMemo(() => asked ?? (publicView ? CALM : usageSignals(tiles ?? [], Object.values(rows), now)), [asked, publicView, tiles, rows, now]);
    return useMemo(() => ({ exhausted, underused7d }), [exhausted, underused7d]);
}

const chibiCache = new Map<string, Sprite>();
/** Back in the Hive after a while: walks catch up at most this much, so you still see agents get where they go. */
const CATCH_UP_S = 1;
function chibiDay(look: string, pose: Pose, tick: number, facing: Facing): Sprite {
    const c = chibiFor(look);
    const key = `${look}:${pose}:${facing}:${tick % 8}`;
    let s = chibiCache.get(key);
    if (!s) chibiCache.set(key, (s = chibiSpriteMap(c, pose, tick % 8, facing)));
    return s;
}

/** The pack's own art for an agent, if it has any: for its model's mascot, else for its harness. */
const packCharacter = (kit: StyleKit, who: Pick<Agent, "harness" | "look">, pose: Pose, tick: number): Sprite | null =>
    (who.look && kit.character?.(who.look, pose, tick)) || (kit.character?.(who.harness, pose, tick) ?? null);

/** A pixel Z, as runs of [x, y, width]. */
const ZED = [[0, 0, 5], [3, 1, 1], [2, 2, 1], [1, 3, 1], [0, 4, 5]] as const;

const nightChibis = new WeakMap<Sprite, Sprite>();
/** After dark they dim with the room (lamps and screens light them up again, on top). Painted once per frame. */
function chibiSprite(look: string, pose: Pose, tick: number, facing: Facing, dark = false, own: Sprite | null = null): Sprite {
    const day = own ?? chibiDay(look, pose, tick, facing);
    return dark ? shaded(day) : day;
}

function shaded(day: Sprite): Sprite {
    let night = nightChibis.get(day);
    if (!night) {
        const img = document.createElement("canvas");
        img.width = day.img.width;
        img.height = day.img.height;
        const g = img.getContext("2d")!;
        g.drawImage(day.img, 0, 0);
        g.globalCompositeOperation = "source-atop";
        g.fillStyle = NIGHT_SHADE;
        g.fillRect(0, 0, day.img.width, day.img.height);
        nightChibis.set(day, (night = { ...day, img }));
    }
    return night;
}

const ink: Record<string, string> = {
    y: "#ffdc62", w: "#fffefa", r: "#ff5739", g: "#44ff96", s: "#a699b0",
    p: "#ff82ce", b: "#65daff", k: "#372749",
};

function drawParticles(g: CanvasRenderingContext2D, particles: NonNullable<ReturnType<typeof frameAt>>["particles"], x: number, y: number) {
    for (const p of particles) {
        const rows = pixels[p.icon];
        const left = Math.round(x + p.x - rows[0]!.length / 2);
        const top = Math.round(y + p.y - rows.length / 2);
        rows.forEach((row, i) => {
            for (let j = 0; j < row.length; j++) {
                if (row[j] === ".") continue;
                g.fillStyle = ink[row[j]!]!;
                g.fillRect(left + j, top + i, 1, 1);
            }
        });
    }
}

const itemCache = new Map<Collectible, Sprite>();
function itemSprite(item: Collectible, dark = false): Sprite {
    let s = itemCache.get(item);
    if (!s) itemCache.set(item, (s = mapSprite(COLLECTIBLE_ART[item], COLLECTIBLE_INK)));
    return dark ? shaded(s) : s;
}

/** Bubble over an agent: what it works on, that it needs you, or that it has no desk. */
type Bubble = { agentId: string; sessionId: string; kind: BubbleKind; text: string };
const BUBBLE_ICON: Record<BubbleKind, string | null> = { alert: "?", nodesk: "+", title: null };

/** The furniture preview while placing or moving: where it would go and whether it fits there. */
/** How long the printer runs after a file is written (ms). */
const PRINT_MS = 4000;
/** Height an activity badge takes up over a head, in text sizes. */
const BADGE_H = 1.9;

type Ghost = { kind: ItemKind; rot?: number; finish?: CounterFinish; skin?: string; col: number; row: number; ok: boolean; movingId?: string };

/** Chair-snap preview when hovering with a chair tool in edit mode. */
type ChairGhost = { chair: ChairKind | null; desk: Item | null; col: number; row: number };

const UNDO_LIMIT = 100;
/** Empty tiles kept around the room while editing, so there is always somewhere to paint the room bigger. */
const MARGIN = 4;

/** A draft step, and where its top-left sits relative to the first draft (to keep the camera still on undo). */
type Step = { layout: Layout; ox: number; oy: number };

/** `editable` shows the pencil that opens the layout editor (not on the bare full-screen view). `live` replaces the real
 *  tool activity (the showroom plays a made-up one). */
export function OfficeView({ styleId, fill = false, editable = false, layout: publicLayout, sessions: publicSessions, agents: publicAgents, live: givenLive, publicView = false }: { styleId: string | null; fill?: boolean; editable?: boolean; layout?: Layout; sessions?: readonly OfficeSession[]; agents?: unknown; live?: OfficeLive; publicView?: boolean }) {
    const navigate = useNavigate();
    const pageScheme = useScheme();
    const phone = useMediaQuery(PHONE);
    const sessions = useOfficeSessions(publicSessions);
    const sessionsLoaded = useStore((s) => s.sessionsLoaded);
    const compactTimes = useStore((s) => s.compactTimes);
    const labels = useRef<{ x: number; y: number; w: number; h: number }[]>([]);
    const chatter = useRef<{ slot: number; talk: ReturnType<typeof conversation>; show: ReturnType<typeof showAt> }>({ slot: -1, talk: null, show: null });
    const toolPuffs = useStore((s) => s.toolPuffs);
    const storeLive = useStore((s) => s.officeLive);
    const officeLive = givenLive ?? storeLive;
    const machineRows = useStore((s) => s.machines);
    const machines = useMemo(() => machineList(machineRows ?? []), [machineRows]);
    const { settings, save } = useAccountSettings(!publicView);
    useEffect(() => {
        if (editable && machineRows === null) void loadMachines().catch(() => undefined);
    }, [editable, machineRows]);

    // the saved office, and the draft while editing (with its undo history)
    useOfficePacks(); // draws again when packs come or go
    const chosen = officeFor(styleId);
    const saved = useMemo(() => publicLayout ?? officeLayout(settings ?? {}, chosen.defaultLayout), [publicLayout, settings, chosen.defaultLayout]);
    const [draft, setDraft] = useState<Layout | null>(null);
    const [draftStyle, setDraftStyle] = useState<string | null>(null);
    const [history, setHistory] = useState<Step[]>([]);
    const [origin, setOrigin] = useState({ x: 0, y: 0 });
    const [tool, setTool] = useState<Tool>({ kind: "move" });
    const [selected, setSelected] = useState<string | null>(null);
    const lastDeskEdit = useRef<string | null>(null);
    const [saving, setSaving] = useState(false);
    const [confirmExit, setConfirmExit] = useState(false);
    const editing = draft !== null;
    const office = editing && draftStyle ? officeFor(draftStyle) : chosen;
    const scheme: Scheme = office.dayNight ? pageScheme : "light";
    const tokens = office.tokens[scheme];
    useEffect(() => {
        void loadBubbleFont(16, tokens.font);
    }, [tokens.font]);
    const layout = draft ?? saved;
    const problems = useMemo(() => (draft ? problemsOf(draft) : []), [draft]);
    useEffect(() => {
        // the phone nav would cover the build panel
        if (!editing) return;
        document.body.dataset.officeEditing = "";
        return () => void delete document.body.dataset.officeEditing;
    }, [editing]);
    const [params, setParams] = useSearchParams();
    /** Moves the camera with the art when the room grows or shrinks on the left/top, so nothing jumps on screen. */
    const shiftCam = (dc: number, dr: number) => {
        if (!dc && !dr) return;
        const { cam: c, view: v } = camRef.current;
        const tile = (TILE * c.scale) / v.dpr;
        live.current.cam = null;
        setCam({ ...c, x: c.x - dc * tile, y: c.y - dr * tile });
    };
    const startEdit = () => {
        setDraft(reframe(saved, MARGIN).layout);
        setDraftStyle(null);
        setOrigin({ x: 0, y: 0 });
        focus.current = null;
        live.current.cam = null;
        setCam(null);
        setHistory([]);
        setSelected(null);
        setHovered(null);
        setShownAgent(null);
        lastDeskEdit.current = null;
        setTool({ kind: "move" });
    };
    useEffect(() => {
        // /hive?edit=1 (from settings) opens the editor
        if (!editable || params.get("edit") !== "1" || !settings) return;
        startEdit();
        setParams((p) => (p.delete("edit"), p), { replace: true });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [editable, params, settings]);
    /** One edit step. `merge` folds it into the previous step (a paint stroke or a drag is one undo). `grow`: re-fit the
     *  margin right away (not mid-stroke, where the tiles under the pointer must stay put). */
    const edit = (next: Layout, merge = false, grow = true) => {
        if (!draft || next === draft) return;
        lastDeskEdit.current = null;
        if (!merge) setHistory((h) => [...h.slice(-UNDO_LIMIT + 1), { layout: draft, ox: origin.x, oy: origin.y }]);
        if (!grow) return setDraft(next);
        const f = reframe(next, MARGIN);
        setDraft(f.layout);
        setOrigin((o) => ({ x: o.x + f.dc, y: o.y + f.dr }));
        shiftCam(f.dc, f.dr);
    };
    /** After a paint stroke: grow the margin out past what was just painted. */
    const settle = () => {
        setDraft((d) => {
            if (!d) return d;
            const f = reframe(d, MARGIN);
            if (f.layout === d) return d;
            setOrigin((o) => ({ x: o.x + f.dc, y: o.y + f.dr }));
            shiftCam(f.dc, f.dr);
            return f.layout;
        });
    };
    const undo = () => {
        const prev = history[history.length - 1];
        if (!prev) return;
        lastDeskEdit.current = null;
        setHistory((h) => h.slice(0, -1));
        setDraft(prev.layout);
        shiftCam(prev.ox - origin.x, prev.oy - origin.y);
        setOrigin({ x: prev.ox, y: prev.oy });
        setSelected((id) => (id && prev.layout.items.some((i) => i.id === id) ? id : null));
    };
    const stopEdit = () => {
        lastDeskEdit.current = null;
        setPanelOpen(false);
        setDraft(null);
        setDraftStyle(null);
        setSelected(null);
        live.current.cam = null;
        setCam(null);
    };
    const saveDraft = async () => {
        if (!draft || problems.length) return;
        setSaving(true);
        try {
            await save((s) => {
                const next = withOfficeLayout(s, reframe(draft, 0).layout);
                return draftStyle ? withOfficeStyle(next, draftStyle) : next;
            });
            stopEdit();
            setConfirmExit(false);
        } finally {
            setSaving(false);
        }
    };
    /** Unsaved work: any undoable step or a changed style. */
    const dirty = history.length > 0 || (draftStyle !== null && draftStyle !== chosen.id);
    /** Until the room is edited it follows the office: someone without a room of their own gets the pack's. */
    const pickStyle = (id: string) => {
        setDraftStyle(id);
        const room = reframe(officeLayout(settings ?? {}, officeFor(id).defaultLayout), MARGIN).layout;
        if (history.length || JSON.stringify(room) === JSON.stringify(draft)) return;
        setDraft(room);
        setSelected(null);
        live.current.cam = null;
        setCam(null);
    };
    /** Leaves the editor, asking first when there is something to lose. */
    const requestExit = () => (dirty ? setConfirmExit(true) : stopEdit());
    const escRef = useRef(() => {});
    escRef.current = () => {
        const step = escapeStep({ toolPicked: tool.kind !== "move", selected: selected !== null, dirty });
        if (step === "drop-tool") setTool({ kind: "move" });
        else if (step === "deselect") setSelected(null);
        else if (step === "ask") setConfirmExit(true);
        else stopEdit();
    };
    /** Delete / Backspace: removes the selected item, unless it is the last door. */
    const delRef = useRef(() => {});
    delRef.current = () => {
        if (!draft || !selected || !canRemoveItem(draft, selected)) return;
        edit(removeItem(draft, selected));
        setSelected(null);
    };
    /** R: turns the selected item (partitions, ...). */
    const rotRef = useRef(() => {});
    rotRef.current = () => {
        if (draft && selected) edit(rotateItem(draft, selected));
    };
    useEffect(() => {
        if (!editing || confirmExit) return;
        const onKey = (e: KeyboardEvent) => {
            const del = e.key === "Delete" || e.key === "Backspace";
            const rot = (e.key === "r" || e.key === "R") && !e.ctrlKey && !e.metaKey && !e.altKey;
            if ((e.key !== "Escape" && !del && !rot) || e.defaultPrevented) return;
            // a dialog on top keeps its own keys
            if (document.querySelector("dialog[open]")) return;
            // typing in a field (a desk's project search, ...) keeps its own keys
            const el = document.activeElement;
            if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement || (el instanceof HTMLElement && el.isContentEditable)) return;
            if (del) {
                e.preventDefault();
                delRef.current();
            } else if (rot) rotRef.current();
            else escRef.current();
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [editing, confirmExit]);
    const seats = useMemo(() => seatsOf(saved), [saved]);
    const blocked = useMemo(() => blockedGrid(saved), [saved]);

    const [kit, setKit] = useState<StyleKit | null>(null);
    useEffect(() => {
        let live = true;
        void office.load(scheme).then((k) => live && setKit(k));
        return () => void (live = false);
    }, [office, scheme]);

    // agents: assigned from the sessions, kept across reloads so the same Claude keeps its desk
    const targets = useRef<AgentBounds[]>([]);
    const walkers = useRef<Walker[]>([]);
    /** Agents that gave up their place and are still walking to the door. */
    const departed = useRef<ReadonlyMap<string, Agent>>(new Map());
    const placedIn = useRef<string | null>(null);
    const layoutKey = useMemo(() => JSON.stringify(saved), [saved]);
    const [dismissals, setDismissals] = useState(() => parseDismissals(publicView ? null : localStorage.getItem(FIRED_KEY)));
    const [agents, setAgents] = useState<Agent[]>(() => (publicView ? [] : parseAgents(localStorage.getItem(AGENTS_KEY))));
    // the saved office comes first, so every device (and a visitor) starts from the same people
    const [poolReady, setPoolReady] = useState(publicView);
    useEffect(() => {
        if (publicView) return;
        let live = true;
        void loadPool().then((pool) => {
            if (!live) return;
            if (pool) setAgents(pool);
            setPoolReady(true);
        });
        return () => void (live = false);
    }, [publicView]);
    // a visitor takes the owner's pool each time it changes; the owner's other screens do the same with each other's
    const [remotePool, setRemotePool] = useState<string | null>(null);
    const poolJson = publicView ? JSON.stringify(publicAgents ?? []) : remotePool;
    const takenPool = useRef<string | null>(null);
    const savedPool = useRef<string | null>(null);
    const activities = useRef(new Map<string, Activity>());
    // ticks on the shared beats (lifeModel), so every screen decides at the same moment
    const [clock, setClock] = useState(() => Date.now());
    // A deadline can fall between office beats, even when no session changes.
    useEffect(() => {
        let deadline = agents.reduce((next, agent) => Math.min(next, departureAt(agent)), Infinity);
        for (const session of sessions) {
            const release = deskReleaseAt(session);
            if (release > clock) deadline = Math.min(deadline, release);
        }
        if (!Number.isFinite(deadline)) return;
        const timer = window.setTimeout(() => setClock(Date.now()), Math.max(0, deadline - Date.now()));
        return () => window.clearTimeout(timer);
    }, [agents, sessions, clock]);
    const quota = useQuotaMood(publicView, clock);
    const preview = useRef(previewSeason(window.location.search));
    const accessoryPreview = useRef(previewAccessory(window.location.search));
    const pieces = useRef<{ key: string; sprite: ItemSprite | null } | null>(null);
    useEffect(() => {
        let timer = 0;
        const next = () => {
            timer = window.setTimeout(() => {
                setClock(Date.now());
                next();
            }, beatOf(Date.now()) + BEAT_MS - Date.now() + 5);
        };
        next();
        // coming back to a hidden tab: rebuild the picture instead of walking on from a stale one
        const back = () => {
            if (document.visibilityState !== "visible") return;
            placedIn.current = null;
            setClock(Date.now());
        };
        document.addEventListener("visibilitychange", back);
        return () => {
            window.clearTimeout(timer);
            document.removeEventListener("visibilitychange", back);
        };
    }, []);
    useEffect(() => {
        if (!publicView && (!sessionsLoaded || !poolReady)) return;
        const incoming = poolJson !== takenPool.current ? parseAgents(poolJson) : null;
        takenPool.current = poolJson;
        const remaining = remainingDismissals(dismissals, sessions);
        if (remaining.size !== dismissals.size) {
            setDismissals(remaining);
            localStorage.setItem(FIRED_KEY, JSON.stringify([...remaining]));
        }
        const visible = sessions.filter((session) => !remaining.has(session.id));
        setAgents((prev) => {
            const pool = (incoming ?? prev).filter((agent) => !remaining.has(dismissalKey(agent)));
            const next = assignAgents(pool, visible, seats, Date.now());
            if (!publicView) localStorage.setItem(AGENTS_KEY, JSON.stringify(next));
            // first load (or a hidden tab coming back): replay the last beats. An edited office keeps everyone who still
            // stands on floor, and they walk to their (maybe moved) seats; anyone else walks in like a newcomer.
            const scene = { layout: saved, blocked, seats, agents: next, sessions };
            if (placedIn.current === null) {
                const now = replay(scene, Date.now());
                walkers.current = now.walkers;
                activities.current = now.plan;
            } else {
                if (placedIn.current !== layoutKey) walkers.current = walkers.current.filter((w) => isFloorTile(tileAt(saved, Math.floor(w.x), Math.floor(w.y))));
                const { goals, plan } = goalsAt(scene, beatOf(Date.now()));
                activities.current = plan;
                walkers.current = retarget(saved, blocked, walkers.current, next, goals, false);
            }
            const staying = new Set(next.map((a) => a.id));
            const walking = new Set(walkers.current.map((w) => w.id));
            departed.current = new Map([...departed.current, ...prev.map((a) => [a.id, a] as const)].filter(([id]) => !staying.has(id) && walking.has(id)));
            placedIn.current = layoutKey;
            return next;
        });
    }, [sessions, sessionsLoaded, seats, saved, layoutKey, blocked, clock, publicView, poolReady, poolJson, dismissals]);
    useEffect(() => {
        if (publicView || !poolReady || !sessionsLoaded || (!agents.length && savedPool.current === null)) return;
        const signature = poolSignature(agents);
        if (signature === savedPool.current) return;
        savedPool.current = signature;
        void savePool(agents);
    }, [agents, poolReady, sessionsLoaded, publicView]);
    useEffect(() => {
        if (publicView || !poolReady) return;
        const id = window.setInterval(() => {
            void loadPool().then((pool) => {
                if (!pool || poolSignature(pool) === savedPool.current) return;
                savedPool.current = poolSignature(pool);
                setRemotePool(JSON.stringify(pool));
            });
        }, BEAT_MS);
        return () => window.clearInterval(id);
    }, [poolReady, publicView]);

    const sessionOf = useMemo(() => new Map(sessions.map((s) => [s.id, s])), [sessions]);

    // what everyone has collected: starter items on arrival, more from finished turns and from wherever they hang out
    const inventory = useInventory(!publicView);
    const pickups = useRef<{ agentId: string; item: Collectible; at: number }[]>([]);
    /** Puts one in the agent's bag, with a "+1" over its head when there was something to pick up. */
    const collect = (agent: Agent, trigger: Trigger, choose: (bags: Bags) => Collectible | null) => {
        const now = Date.now();
        const key = bagKey(agent);
        let item: Collectible | null = null;
        const changed = inventory.change((bags) => ((item = choose(bags)) ? pickUp(bags, key, item, trigger, now) : bags));
        if (changed && item) pickups.current = [...pickups.current.filter((p) => now - p.at < PUFF_MS), { agentId: agent.id, item, at: now }];
    };
    const collectRef = useRef(collect);
    collectRef.current = collect;
    useEffect(() => {
        if (publicView || !sessionsLoaded) return;
        const owners = agents.map((a): Owner => ({ id: bagKey(a), harness: a.harness, look: a.look, pinned: sessionOf.get(bagKey(a))?.pinned }));
        inventory.change((bags) => ensureBags(bags, owners, Date.now()));
    }, [agents, sessionOf, sessionsLoaded, publicView, inventory.change]);
    const wasWorking = useRef<ReadonlySet<string>>(new Set());
    useEffect(() => {
        for (const sid of finishedTurns(wasWorking.current, sessions)) {
            const agent = stateRef.current.agents.find((a) => a.sessionId === sid);
            const turn = getState().sessions[sid]?.latestTurnStatus;
            if (agent && turn !== "cancelled" && turn !== "failed") collectRef.current(agent, "turn", (bags) => (bags[sid] ? turnItem(bags[sid]) : null));
        }
        wasWorking.current = new Set(sessions.filter((s) => s.working).map((s) => s.id));
    }, [sessions]);
    useEffect(() => {
        if (publicView) return;
        const id = window.setInterval(() => {
            const { agents, layout, editing } = stateRef.current;
            // a hidden tab doesn't walk anyone, so nobody gets anywhere new
            if (editing || document.visibilityState !== "visible") return;
            for (const w of walkers.current) {
                const agent = agents.find((a) => a.id === w.id);
                if (!agent || !w.arrived || w.closing || w.goal.kind !== "seat") continue;
                const doing = activities.current.get(w.id);
                const item = doing
                    ? visitItem(doing.act, layout.items.find((i) => i.id === doing.itemId)?.kind)
                    : agent.sessionId ? servedItem(atDesk(layout, w.id, Date.now())) : null;
                if (item) collectRef.current(agent, item, () => item);
            }
        }, 1000);
        return () => window.clearInterval(id);
    }, [publicView]);

    const [hovered, setHovered] = useState<string | null>(null);
    const bubbles = useMemo<Bubble[]>(
        () =>
            editing
                ? []
                : agents.flatMap((a): Bubble[] => {
                      const sid = a.sessionId ?? a.lastSessionId;
                      const s = sid ? sessionOf.get(sid) : undefined;
                      const kind = bubbleOf(a, s, hovered === a.id);
                      // visitors only see who needs a look: no session titles, no layout hints
                      if (!s || !kind || (publicView && kind !== "alert")) return [];
                      return [{ agentId: a.id, sessionId: s.id, kind, text: kind === "alert" ? t("officeNeedsYou") : kind === "nodesk" ? t("officeNoDesk") : s.title }];
                  }),
        [agents, sessionOf, hovered, editing, publicView],
    );

    // drawing: integer device-pixel scale so every art pixel stays square
    const wrap = useRef<HTMLDivElement>(null);
    const cv = useRef<HTMLCanvasElement>(null);
    /** How far an accessory sticks out over its agent, by agent id: bubbles go above it. */
    const rises = useRef(new Map<string, number>());
    const bubbleEls = useRef(new Map<string, HTMLElement>());
    const artW = layout.cols * TILE;
    const artH = layout.rows * TILE;
    const [box, setBox] = useState({ w: 0, h: 0 });
    useEffect(() => {
        const el = wrap.current;
        if (!el) return;
        const fit = () => {
            setBox({ w: el.clientWidth, h: el.clientHeight });
            // how far the pane sits from the window's left edge: the room is drawn that far under the sidebar too
            el.style.setProperty("--office-bleed", `${Math.max(0, el.getBoundingClientRect().left)}px`);
        };
        fit();
        const ro = new ResizeObserver(fit);
        ro.observe(el);
        return () => ro.disconnect();
    }, []);
    // the build panel takes the bottom of the box while editing
    const dock = useRef<HTMLDivElement>(null);
    const [dockH, setDockH] = useState(0);
    useEffect(() => {
        const el = dock.current;
        if (!el) return setDockH(0);
        const fit = () => setDockH(el.offsetHeight + 10);
        fit();
        const ro = new ResizeObserver(fit);
        ro.observe(el);
        return () => ro.disconnect();
    }, [editing]);
    const dpr = typeof window === "undefined" ? 1 : window.devicePixelRatio || 1;
    // the agent whose conversation or ID card is open, also while it walks out
    const [shownAgent, setShownAgent] = useState<string | null>(null);
    const shown = editing || !shownAgent ? undefined : (agents.find((a) => a.id === shownAgent) ?? departed.current.get(shownAgent));
    /** What its card hides of the view. */
    const [cover, setCover] = useState<Cover | undefined>(undefined);
    const cardOpen = !!shown && !publicView;
    useLayoutEffect(() => {
        const el = wrap.current;
        const card = cardOpen ? el?.parentElement?.querySelector<HTMLElement>(".office-agent-panel, .agent-popup") : null;
        if (!el || !card) return setCover(undefined);
        const measure = () => {
            // where it comes to rest, not where its entrance animation has it now
            const at = card.offsetParent?.getBoundingClientRect();
            const next = coverOf(el.getBoundingClientRect(), { left: (at?.left ?? 0) + card.offsetLeft, top: (at?.top ?? 0) + card.offsetTop, width: card.offsetWidth });
            setCover((c) => (c && c.right === next.right && c.bottom === next.bottom ? c : next));
        };
        measure();
        const ro = new ResizeObserver(measure);
        ro.observe(el);
        ro.observe(card);
        return () => ro.disconnect();
    }, [cardOpen, phone]);
    // when viewing, the camera frames a bit of sky above the room and of the building below it (editing has its own
    // margin to grow the room into)
    const view: View = useMemo(
        () => ({ w: box.w || artW, h: Math.max(1, (box.h || artH) - dockH), dpr, artW, artH, pad: editing ? undefined : OUTSIDE_VIEW_PAD, cover }),
        [box, dpr, artW, artH, dockH, editing, cover],
    );
    // null: the whole room, centered (follows resizes); set once you zoom or drag
    const [camState, setCam] = useState<Cam | null>(null);
    const cam = camState ? clampCam(camState, view, false) : fitCam(view);
    // Draw at whole device pixels, then apply the remaining fractional zoom in placeRoom.
    const scale = Math.round(cam.scale);
    const camRef = useRef({ cam, view });
    camRef.current = { cam, view };
    const live = useRef<LiveCam>({ cam: null });
    /** The close-up on an agent, or the way back from it; null while the camera is the user's. */
    const focus = useRef<Focus | null>(null);
    const letGo = useRef(() => void (focus.current = null));
    const { dragged, halt } = useZoomPan(wrap, camRef, setCam, live, letGo);
    const shownRef = useRef(shownAgent);
    shownRef.current = shownAgent;
    const openAgent = (id: string) => {
        halt.current();
        focus.current = focusOn(focus.current, id, live.current.cam ?? camState);
        setShownAgent(id);
    };
    const closeAgent = () => {
        if (shownRef.current === null) return;
        shownRef.current = null;
        halt.current();
        focus.current = unfocus(focus.current, camNow());
        setShownAgent(null);
    };
    const fireAgent = (agent: Agent) => {
        closeAgent();
        const updated = new Map(dismissals).set(dismissalKey(agent), Math.max(Date.now(), shownSession?.quietSince ?? 0));
        setDismissals(updated);
        localStorage.setItem(FIRED_KEY, JSON.stringify([...updated]));
        walkers.current = walkers.current.filter((w) => w.id !== agent.id);
        const next = agents.filter((a) => a.id !== agent.id);
        localStorage.setItem(AGENTS_KEY, JSON.stringify(next));
        setAgents(next);
    };
    const closeRef = useRef(closeAgent);
    closeRef.current = closeAgent;
    useEffect(() => {
        if (!cardOpen) return;
        const onKey = (e: KeyboardEvent) => {
            // a dialog on top closes first (on a phone the card is one)
            if (e.key !== "Escape" || e.defaultPrevented || document.querySelector("dialog[open]")) return;
            closeRef.current();
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [cardOpen]);
    /** Moves the close-up on by `dt` seconds. */
    const stepCamera = (dt: number) => {
        const id = shownRef.current;
        // out of the door: nothing left to show
        if (id !== null && !stateRef.current.agents.some((a) => a.id === id) && !walkers.current.some((w) => w.id === id)) closeRef.current();
        const f = focus.current;
        if (!f) return;
        const { cam, view } = camRef.current;
        const w = walkers.current.find((w) => w.id === f.agentId);
        const target = focusTarget(f, view, w ? { x: w.x * TILE, y: w.y * TILE - BODY } : null);
        if (!target) return;
        const next = stepFocus(camNow(), f.motion, target, view, dt, reducedMotion.current);
        f.motion = next.motion;
        if (f.agentId === null && next.landed) {
            focus.current = null;
            live.current.cam = null;
            camRef.current = { cam: target, view };
            setCam(f.saved && target);
            return;
        }
        live.current.cam = next.cam;
        // zoomed all the way: from here on the room is drawn at that scale, not stretched to it
        if (next.scaled && cam.scale !== next.cam.scale) {
            camRef.current = { cam: next.cam, view };
            setCam(next.cam);
        }
    };

    const ghost = useRef<Ghost | null>(null);
    const quotaAt = useMemo(() => quotaSpots(layout, editing ? CALM : quota), [layout, editing, quota]);
    const chairGhost = useRef<ChairGhost | null>(null);
    const elevatorOpen = useRef(0);
    const stateRef = useRef({ agents, sessionOf, layout, editing, selected, problems, office, kit, toolPuffs, officeLive, compactTimes, tokens, quota, quotaAt, dark: scheme === "dark" });
    stateRef.current = { agents, sessionOf, layout, editing, selected, problems, office, kit, toolPuffs, officeLive, compactTimes, tokens, quota, quotaAt, dark: scheme === "dark" };

    // the outside: sky, clouds and the tower under the room, on a canvas behind the whole page (nav included)
    const outsideCv = useRef<HTMLCanvasElement>(null);
    const [page, setPage] = useState({ w: 0, h: 0 });
    useEffect(() => {
        const fit = () => setPage({ w: window.innerWidth, h: window.innerHeight });
        fit();
        window.addEventListener("resize", fit);
        return () => window.removeEventListener("resize", fit);
    }, []);
    const outside = useRef(new OutsideRenderer());
    const reducedMotion = useRef(false);
    useEffect(() => {
        const mq = window.matchMedia?.("(prefers-reduced-motion: reduce)");
        if (!mq) return;
        const set = () => void (reducedMotion.current = mq.matches);
        set();
        mq.addEventListener("change", set);
        return () => mq.removeEventListener("change", set);
    }, []);
    /** The room's top-left in whole device pixels, so the room and the tower under it line up pixel for pixel. */
    const roomAt = (c: Cam) => ({ x: Math.round(c.x * dpr), y: Math.round(c.y * dpr) });
    /** Where the camera is right now: a gesture in progress, else the settled one. */
    const camNow = () => live.current.cam ?? camRef.current.cam;
    // the room is moved here, not through React, so a drag or pinch never waits for a render. Its canvas keeps the
    // settled scale; an in-between pinch scale stretches it with CSS while the camera moves.
    const roomEl = useRef<HTMLDivElement>(null);
    const zoomGround = useRef<HTMLDivElement>(null);
    const placed = useRef("");
    const placeRoom = () => {
        const el = roomEl.current;
        if (!el) return false;
        const c = camNow();
        const at = roomAt(c);
        const tf = `translate3d(${at.x / dpr}px, ${at.y / dpr}px, 0) scale(${c.scale / scale})`;
        // CSSOM rounds fractional values on readback. Compare our own strings instead.
        if (placed.current === tf) return false;
        placed.current = tf;
        el.style.transform = tf;
        return true;
    };
    useLayoutEffect(() => void placeRoom());

    useEffect(() => {
        const canvas = cv.current;
        if (!canvas || !kit) return;
        const g = canvas.getContext("2d")!;
        const dpr = window.devicePixelRatio || 1;
        let raf = 0;
        let last = Date.now();
        let drawn = -Infinity;
        let frozen = false;
        const ground = zoomGround.current;
        let stepped = performance.now();
        const frame = (now: number) => {
            raf = requestAnimationFrame(frame);
            // nothing at all while the room is not on screen (a hidden pane)
            if (canvas.offsetParent === null) return;
            // the camera follows the finger every frame; the room itself animates at 30 fps, plenty for pixel art
            stepCamera(Math.min(0.1, Math.max(0, (now - stepped) / 1000)));
            stepped = now;
            const moved = placeRoom();
            // Paint once without labels and detach the tower from the sky. Subsequent
            // zoom frames only move the common CSS layer, including its hit targets.
            const zooming = camNow().scale !== camRef.current.cam.scale;
            const paint = officeFrame(now, drawn, moved, frozen, zooming);
            if (paint === "transform") return;
            const due = paint === "scene";
            frozen = zooming;
            roomEl.current?.toggleAttribute("data-zooming", zooming);
            if (!zooming && ground?.firstChild) ground.replaceChildren();
            if (due) {
                drawn = now;
                const wall = Date.now();
                const elapsed = Math.min(30, Math.max(0, (wall - last) / 1000));
                const dt = Math.min(0.1, elapsed);
                last = wall;
                walkers.current = walk(walkers.current, elapsed);
                const wantOpen = !stateRef.current.editing && shouldElevatorOpen(stateRef.current.layout, walkers.current);
                elevatorOpen.current = stepElevatorOpen(elevatorOpen.current, wantOpen, dt);
            }
            const oc = outsideCv.current;
            const og = oc?.getContext("2d");
            if (oc && og) {
                const st = stateRef.current;
                const c = camNow();
                const at = roomAt(c);
                const rect = wrap.current?.getBoundingClientRect();
                const roomDx = Math.round((rect?.left ?? 0) * dpr) + at.x;
                const roomDy = Math.round((rect?.top ?? 0) * dpr) + at.y;
                const camPan = { x: (c.x * dpr) / scale, y: (c.y * dpr) / scale };
                outside.current.draw(og, { zoomGround: zooming ? ground : null, layout: st.layout, outside: st.office.outside, dark: st.dark, hours: localHours(new Date()), season: seasonNow(), scale, roomScale: c.scale, roomDx, roomDy, camPan, now: Date.now(), reducedMotion: reducedMotion.current });
            }
            if (!due) return;
            draw(g, kit, now);
            for (const w of walkers.current) {
                const el = bubbleEls.current.get(w.id);
                if (!el) continue;
                el.style.visibility = (w.wait ?? 0) > 0.12 || w.closing ? "hidden" : "";
                const top = w.y * TILE - (packCharacter(kit, w, "idle", 0)?.h ?? chibiFor(lookOf(w)).frame("idle", 0).length) - (rises.current.get(w.id) ?? 0) - 2;
                el.style.transform = `translate(${(w.x * TILE * scale) / dpr}px, ${(top * scale) / dpr}px) translate(-50%, -100%)`;
            }
        };
        raf = requestAnimationFrame(frame);
        return () => cancelAnimationFrame(raf);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [kit, scale, dpr, artW, artH, page.w, page.h, tokens.backdrop]);

    function seasonNow() {
        return preview.current ?? seasonFor(new Date());
    }

    /** The seasonal centerpiece, painted once per season and light. */
    function centerpiece() {
        const season = seasonNow();
        const { dark } = stateRef.current;
        const today = new Date();
        const year = today.getFullYear() + (today.getMonth() >= 6 ? 1 : 0);
        const key = `${season}:${dark}:${year}`;
        if (pieces.current?.key !== key) {
            const sp = seasonPiece(season, year);
            pieces.current = { key, sprite: sp && (dark ? dimSprite(sp) : sp) };
        }
        return pieces.current.sprite;
    }

    function draw(g: CanvasRenderingContext2D, k: StyleKit, now: number) {
        const { layout, editing, selected, problems, quota, quotaAt } = stateRef.current;
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.imageSmoothingEnabled = false;
        g.clearRect(0, 0, g.canvas.width, g.canvas.height);
        g.setTransform(scale, 0, 0, scale, 0, 0);
        const blit = (sp: Sprite, x: number, y: number) => g.drawImage(sp.img, Math.round(x), Math.round(y), sp.w, sp.h);

        // walls with floor behind them, furniture and agents, drawn back to front
        targets.current.length = 0;
        const things: { y: number; draw: () => void }[] = [];
        // Filled by the lead actor before the sorted furniture layers draw.
        let prop: { id: string; dx: number; width: number; pivot: number } | undefined;
        // not while furnishing: nothing may hide from the one arranging it
        const hold: Hold | undefined = editing ? undefined : (r, draw) => things.push({ y: r + 1, draw });
        paintTiles(g, layout, k, hold);

        // from the wall clock, so a rally or a TV show looks the same on every screen
        const wall = Date.now();
        const tick = Math.floor(wall / 250);
        const gh = editing ? ghost.current : null;
        const entry = entryDoor(layout);
        const deskActivity = new Map<string, DeskActivity>();
        // tool-call puffs and z's, drawn over everything once the room is done
        const overhead: (() => void)[] = [];
        if (!editing) {
            const { agents: as, sessionOf: so } = stateRef.current;
            const byId = new Map(as.map((a) => [a.id, a]));
            for (const w of walkers.current) {
                if (!w.arrived || w.goal.kind !== "seat") continue;
                const a = byId.get(w.id);
                const s = a?.sessionId ? so.get(a.sessionId) : undefined;
                const prev = deskActivity.get(w.goal.seat.itemId);
                deskActivity.set(w.goal.seat.itemId, s?.working || prev === "working" ? "working" : "seated");
            }
        }
        // furniture somebody is using: open fridge, rally on the table, TV on (it also needs a watcher)
        if (!editing) {
            const using = new Map<string, number>();
            for (const w of walkers.current) {
                const a = activities.current.get(w.id);
                if (a && w.arrived) using.set(a.act === "tv" ? "tv" : a.itemId, (using.get(a.act === "tv" ? "tv" : a.itemId) ?? 0) + 1);
            }
            for (const it of layout.items) {
                const here = using.get(it.kind === "tv" ? "tv" : it.id) ?? 0;
                if (here >= (it.kind === "pingpong" ? 2 : 1)) deskActivity.set(it.id, "working");
            }
        }
        // a printer prints for a few seconds after any agent writes or edits a file
        if (!editing) {
            const wrote = wroteRecently(stateRef.current.toolPuffs, now, PRINT_MS);
            for (const it of layout.items) if (it.kind === "printer") deskActivity.set(it.id, wrote ? "working" : "empty");
        }
        // dressed up for whatever is being celebrated (not while furnishing)
        const season = editing ? "none" : seasonNow();
        const still = reducedMotion.current;
        const lights = editing ? [] : [...lightsOf(layout, deskActivity, season, still ? 0 : tick), ...quotaLights(quotaAt, wall, still)];
        drawAuras(g, layout, lights, stateRef.current.dark);
        const drawItem = (it: Item, alpha = 1, bringCounter = true) => {
            const onTop = layerOf(it.kind) === "counter";
            // an appliance never floats: over bare floor it shows the counter it will bring along
            if (onTop && bringCounter && !counterAt(layout, it.col, it.row)) drawItem({ id: `${it.id}:counter`, kind: "counter", col: it.col, row: it.row }, alpha);
            let sp = it.kind === "centerpiece" ? (centerpiece() ?? k.item(it)) : k.item(it);
            if (!sp) return;
            if (sp.connected) {
                sp = sp.connected(counterEdges(it, layout.items, gh?.movingId));
            }
            // what hangs on a standing wall is drawn right after that wall, the rest straight onto the room
            const foot = itemBottom(it);
            const standing = !!hold && !!FOOTPRINT[it.kind].onWall && Array.from({ length: sizeOf(it).w }, (_, i) => it.col + i).some((c) => standsUp(layout, c, foot - 1));
            const hang = (draw: () => void) => (standing ? hold!(foot - 1, draw) : draw());
            // the active entry elevator draws its lit interior behind agents and sliding doors in front of the cab
            if (!editing && alpha === 1 && it.kind === "elevator" && entry?.id === it.id && sp.elevator) {
                const ev = sp.elevator;
                const x = it.col * TILE + (sp.dx ?? 0);
                const top = itemBottom(it) * TILE + (sp.dy ?? 0) - sp.h;
                hang(() => blit(ev.cab, x, top));
                things.push({
                    y: itemBottom(it),
                    draw: () => {
                        const open = elevatorOpen.current;
                        const slide = Math.round(open * ev.slide);
                        g.save();
                        g.beginPath();
                        g.rect(Math.round(x + ev.openX), Math.round(top + ev.openY), ev.openW, ev.openH);
                        g.clip();
                        blit(ev.doorL, x + ev.openX - slide, top + ev.openY);
                        blit(ev.doorR, x + ev.openX + ev.doorL.w + slide, top + ev.openY);
                        g.restore();
                        blit(ev.frame, x, top);
                        if (open > 0.05) {
                            g.fillStyle = ev.indicator;
                            g.fillRect(Math.round(x + 15), Math.round(top + 6), 2, 1);
                        }
                    },
                });
                return;
            }
            const activity: DeskActivity = !editing && alpha === 1 ? (deskActivity.get(it.id) ?? "empty") : "empty";
            const push = (layer: Sprite & { dx?: number; dy?: number; holes?: readonly Hole[] }, y: number, overlay?: typeof sp.overlay) => {
                const x = it.col * TILE + (layer.dx ?? 0);
                const bottom = itemBottom(it) * TILE + (layer.dy ?? 0);
                const d = () => {
                    // see-through glass (only solid placements: a ghost being dragged keeps the wall behind it)
                    if (alpha === 1) punchHoles(g, layer, x, bottom - layer.h);
                    g.globalAlpha = alpha;
                    const react = prop?.id === it.id && (!isDeskKind(it.kind) || layer === sp.back);
                    if (react && prop) {
                        g.save();
                        g.translate(prop.pivot + prop.dx, 0);
                        g.scale(prop.width, 1);
                        g.translate(-prop.pivot, 0);
                    }
                    blit(layer, x, bottom - layer.h);
                    if (overlay && (activity !== "empty" || sp.live)) overlay(g, Math.round(x), Math.round(bottom - layer.h), tick, activity);
                    if (react) g.restore();
                    g.globalAlpha = 1;
                };
                if (FOOTPRINT[it.kind].onWall) hang(d);
                else things.push({ y, draw: d });
            };
            if (sp.back) push(sp.back, it.row + 0.5);
            push(sp, itemBottom(it) + (onTop ? 0.001 : 0), sp.overlay);
        };
        const moving = gh?.movingId ? layout.items.find((i) => i.id === gh.movingId) : undefined;
        const riding = moving ? itemsOn(layout, moving) : [];
        for (const it of layout.items) drawItem(it, it === moving || riding.includes(it) ? 0.35 : 1);
        drawGarlands(g, layout, season, tick, hold);
        const hangUp = (row: number, draw: () => void) => (hold ? hold(row, draw) : draw());
        const { alarm, gauge, beacons } = quotaAt;
        if (alarm) hangUp(alarm.row, () => drawAlarm(g, alarm, wall, still));
        if (gauge) hangUp(gauge.row, () => drawGauge(g, gauge, wall, still));
        beacons.forEach((b, i) => hangUp(b.row, () => drawBeacon(g, b, wall, i, still)));
        if (gh) drawItem({ id: "ghost", kind: gh.kind, col: gh.col, row: gh.row, chair: placedChair(gh.kind), finish: gh.finish, skin: gh.skin }, 0.75);
        // a counter on the move carries what stands on it
        if (gh) for (const it of riding) drawItem({ ...it, id: `${it.id}:ghost`, col: gh.col, row: gh.row }, 0.75, false);
        const cg = editing ? chairGhost.current : null;
        if (cg?.desk && cg.chair) {
            const previewSp = k.item({ ...cg.desk, chair: cg.chair });
            if (previewSp?.back) {
                const back = previewSp.back;
                const x = cg.desk.col * TILE + (back.dx ?? 0);
                const bottom = itemBottom(cg.desk) * TILE + (back.dy ?? 0);
                things.push({
                    y: cg.desk.row + 0.51,
                    draw: () => {
                        g.globalAlpha = 0.85;
                        blit(back, x, bottom - back.h);
                        g.globalAlpha = 1;
                    },
                });
            }
        }
        /** Heads by session, for the messages that fly between them. */
        const heads = new Map<string, Pt>();
        if (!editing) {
            const { agents: as, sessionOf: so, toolPuffs: puffs, officeLive: doings } = stateRef.current;
            const byId = new Map(as.map((a) => [a.id, a]));
            const slot = Math.floor(wall / CHAT_MS);
            const age = wall % CHAT_MS;
            // Freeze the cast for the whole exchange. A late arrival shouldn't steal a reply.
            if (chatter.current.slot !== slot) {
                const people: Speaker[] = [];
                for (const w of walkers.current) {
                    if (!w.arrived || w.closing) continue;
                    const agent = byId.get(w.id);
                    if (!agent) continue;
                    const session = agent.sessionId ? so.get(agent.sessionId) : undefined;
                    const act = activities.current.get(w.id);
                    const source = layout.items.find((i) => i.id === act?.itemId)?.kind;
                    const desk = w.goal.kind === "seat" && w.goal.seat.kind === "desk";
                    if (session?.needsYou) continue;
                    const asleep = w.goal.kind === "seat" && (!act || act.act === "nap") && isAsleep(agent, session, wall);
                    const topic = session?.working ? "work" : asleep ? "nap" : desk ? "desk" : agent.sessionId || act?.act === "nap" ? null
                        : act ? topicFor(act.act, act.holding ?? source) : w.goal.kind === "seat" ? null : "wander";
                    if (topic) people.push({ id: w.id, topic, source, x: w.x, y: w.y });
                }
                const show = reducedMotion.current ? null : showAt(people, slot);
                chatter.current = { slot, show, talk: show ? null : conversation(people, slot, quota.underused7d && !quota.exhausted) };
            }
            const { talk, show } = chatter.current;
            const line = lineAt(talk, age);
            const frame = show && !reducedMotion.current ? frameAt(show.trick, age) : null;
            let comment: (() => void) | undefined;
            let liveCompact = false;
            // how many are on each couch: somebody with it to themselves stretches out
            const couches = new Map(layout.items.filter((i) => i.kind === "sofa").map((i) => [i.id, i]));
            const sitters = new Map<string, number>();
            for (const w of walkers.current) if (w.arrived && w.goal.kind === "seat") sitters.set(w.goal.seat.itemId, (sitters.get(w.goal.seat.itemId) ?? 0) + 1);
            for (const w of walkers.current) {
                const a = byId.get(w.id) ?? departed.current.get(w.id);
                const s = a?.sessionId ? so.get(a.sessionId) : undefined;
                const seated = w.arrived && w.goal.kind === "seat";
                const doing = w.goal.kind === "seat" && w.goal.seat.id.startsWith("act:") ? activities.current.get(w.id) : undefined;
                const moving = !w.arrived && !(w.wait ?? 0) && !w.closing;
                const handsBusy = doing?.act === "lift" || doing?.act === "ping" || doing?.act === "arcade" || doing?.act === "sketch";
                const sid = a?.sessionId;
                const present = w.arrived && !w.closing && !s?.needsYou;
                const asleep = !!a && seated && (!doing || doing.act === "nap") && isAsleep(a, s, wall);
                const eligible = (p: Speaker) => present && p.id === w.id && p.x === w.x && p.y === w.y &&
                    (p.topic === "work" ? s?.working : p.topic === "nap" ? asleep : p.topic === "desk" ? !s?.working && !doing && !asleep : !sid);
                const completed = sid && stateRef.current.compactTimes[sid];
                const live = completed ? compactAt(wall - completed) : null;
                const motion = show && !live && (eligible(show.lead) || (show.partner && eligible(show.partner))) ? frame : null;
                if (motion && w.goal.kind === "seat" && (motion.propX || motion.width !== 1)) {
                    prop = { id: w.goal.seat.itemId, dx: motion.propX, width: motion.width, pivot: w.x * TILE };
                }
                const spontaneous = talk?.compact && eligible(talk.first);
                const squash = reducedMotion.current ? null : live ?? motion ?? (spontaneous ? compactAt(age) : null);
                const speaking = motion && show?.lead.id === w.id ? motion.text : line && eligible(line.speaker) ? line.text : null;
                const pose: Pose = motion ? (motion.facing === "down" ? "idle" : "walk") : moving || doing?.act === "run" ? "walk"
                    : handsBusy || (seated && s?.working) ? "work"
                    : asleep ? "sleep" : "idle";
                const family = waifuFamily(lookOf(w), w.id);
                const custom = family && WAIFU_SPRITES[family];
                const own = custom ? null : packCharacter(k, w, pose, tick);
                const look = custom ? `waifu:${family}` : lookOf(w);
                const chibi = chibiFor(look);
                const { walkMs } = chibi;
                const beat = pose === "walk" && walkMs ? Math.floor(Date.now() / walkMs) : tick;
                const facing = motion?.facing ?? (moving ? w.facing : "down");
                const sp = chibiSprite(look, pose, beat, facing, stateRef.current.dark, own);
                // on a couch it lies down under a blanket; at a desk it just nods off
                const phase = w.id.length * 397 + w.id.charCodeAt(w.id.length - 1) * 131;
                const breath = pose === "sleep" && !reducedMotion.current ? breathAt(wall, phase) : 0;
                const couch = pose === "sleep" && !live && w.goal.kind === "seat" ? couches.get(w.goal.seat.itemId) : undefined;
                const place = couch && w.goal.kind === "seat" && w.goal.seat.id.endsWith(":1") ? 1 : 0;
                const lie = couch && lieOn(couch, place);
                const tucked = lie && tuckIn(own ?? chibiDay(look, pose, beat, facing), lie, own ? Math.round(sp.h * 0.6) : chibi.chin, roomFor(lie, sitters.get(couch.id) === 1), breath, place * 2 + (phase % 2));
                const bed = tucked && stateRef.current.dark ? shaded(tucked) : tucked;
                const bedAt = couch && bed && bedSpot(couch, place, bed);
                const head = bed && bedAt ? { x: bedAt.x + (lie === "left" ? 7 : lie === "right" ? bed.w - 7 : bed.w / 2), y: bedAt.y } : { x: w.x * TILE, y: w.y * TILE - sp.h };
                const bag = a && inventory.latest.current[bagKey(a)];
                const carried = bag?.held ?? null;
                // the crown is worn, over whatever the season put there; hats are cut to the usual agents' heads
                const crowned = carried === "crown" && !own;
                const wears = a && accessoryOf(bagKey(a), bag);
                const accessory = (a && accessoryPreview.current?.(as.indexOf(a))) ?? (wears && !wears.off ? wears.id : null);
                const worn = outfit(accessory, own ? null : hatFor(season, w.id, new Date()), crowned);
                const hat = own || bed ? null : worn.hat;
                const seen = worn.accessory && (own ? outlinedHead(outlineOf(own)) : seenHead(chibi, chibi.frame(pose, beat % 8, facing), pose, facing));
                /** The accessory, in the pixels of what is drawn. Glasses come off for a lie-down. */
                const adorn = (step: number) => {
                    if (!seen || !worn.accessory || (tucked && worn.accessory === "round_glasses")) return [];
                    const px = accessoryPixels(worn.accessory, seen, step);
                    return tucked && lie ? inBed(px, tucked, lie, sp.w) : px;
                };
                const adornment = adorn(reducedMotion.current ? 0 : tick);
                const rise = riseOver(adorn(0), 0);
                if (rise) rises.current.set(w.id, rise);
                else rises.current.delete(w.id);
                const wear = (left: number, top: number) => drawAccessory(g, adornment, Math.round(left), Math.round(top), stateRef.current.dark && worn.accessory !== "mini_halo");
                // someone resting still gets the mail for the session it last worked on
                const reads = sid ?? a?.lastSessionId;
                if (reads && !w.closing && (sid || !heads.has(reads))) heads.set(reads, head);
                // hidden during a comedy routine, whose props need the room over the head
                const badge = pose === "work" && sid && s?.working && !bubbleEls.current.has(w.id) ? badgeAt(doings.activity[sid], wall) : null;
                /** Everything else over the head moves up by this much, above the badge. */
                const lifted = rise + (badge ? (BADGE_H * badgeSize()) / scale : 0);
                if (badge) overhead.push(() => overText(g, tiny() ? "" : badge, head.x, head.y - rise - 5, badgeSize(), 1, true, undefined, activityIcon(badge)));
                if (live && !liveCompact) {
                    liveCompact = true;
                    comment = undefined;
                }
                if (live?.label || (!liveCompact && speaking)) {
                    const text = live ? "/compact" : speaking!;
                    const size = Math.max(11 * dpr, Math.min(16 * dpr, scale * 3.5));
                    const y = head.y - lifted - (motion ? show?.trick === "duck" ? 16 : 6 : 0) - Math.max(8, (size + 5 * dpr) / scale);
                    comment = () => overText(g, text, head.x, y, size, 1, true, w.id);
                }
                // eating or drinking right there, working or dozing
                const having = seated && !doing && a?.sessionId ? atDesk(layout, w.id, Date.now()) : null;
                if (having && !squash) overhead.push(() => drawServed(g, having, head.x, w.y * TILE, tick));
                if (doing?.act === "toaster" && w.arrived) {
                    const line = toasterLine(Date.now());
                    const it = layout.items.find((i) => i.id === doing.itemId);
                    const at = line.who === "agent" || !it ? head : { x: (it.col + 0.5) * TILE, y: itemBottom(it) * TILE - 24 };
                    const size = Math.max(10, Math.min(15, scale * 3.5));
                    overhead.push(() => overText(g, t(line.text), at.x, at.y - 6, size, 1, true));
                }
                if (pose === "work" && sid && puffs[sid]?.length) overhead.push(() => drawPuffs(g, puffs[sid]!, head.x, head.y - lifted));
                else if (pose === "sleep" && !speaking && !live && !reducedMotion.current) overhead.push(() => drawZzz(g, head.x, head.y - rise, Date.now() + phase));
                // sitting or standing on top of furniture is drawn over it; standing beside it sorts by feet
                const onTop = !doing || doing.act === "tv" || doing.act === "run" || doing.act === "nap";
                const aim = onTop && w.goal.kind === "seat" && w.goal.seat.layer === "front" ? w.goal.seat : undefined;
                const target = aim && layout.items.find((i) => i.id === aim.itemId);
                // climbing on counts too, or somebody coming from behind stays hidden behind it until they get there
                const item = target && (seated || standsOn(target, w)) ? target : undefined;
                // hands already full of a snack, a paddle, a book, ...
                const handsFull = !!having || !!doing?.holding || handsBusy || doing?.act === "water" || doing?.act === "read";
                const inHand = carried && !crowned && !handsFull && !squash && !bed ? itemSprite(carried, stateRef.current.dark) : null;
                const carry = inHand && (() => drawCarried(g, inHand, head.x, w.y * TILE, moving && facing === "left"));
                // behind a desk it stands on the desk
                const deskOf = seated && !doing && w.goal.kind === "seat" && w.goal.seat.layer === "behind" ? w.goal.seat.itemId : null;
                const desk = deskOf ? layout.items.find((i) => i.id === deskOf) : undefined;
                if (carry && desk) things.push({ y: itemBottom(desk) + 0.02, draw: carry });
                const pickup = pickups.current.findLast((p) => p.agentId === w.id);
                const pop = pickup && puffAt(wall - pickup.at, reducedMotion.current ? 0 : 14);
                if (pickup && pop) overhead.push(() => overText(g, "+1", head.x, head.y - lifted - 8 + pop.dy, Math.max(12 * dpr, Math.min(18 * dpr, scale * 4)), pop.alpha, true, undefined, itemSprite(pickup.item), true));
                things.push({
                    // a couch along the room: the one lower down lies in front
                    y: item ? itemBottom(item) + 0.01 + place * 0.001 : w.y,
                    draw: () => {
                        if (!seated) {
                            g.fillStyle = "rgba(40, 20, 60, 0.18)";
                            g.fillRect(Math.round(w.x * TILE - 5), Math.round(w.y * TILE - 1), 10, 2);
                        }
                        if (family && !custom) {
                            const pulse = reducedMotion.current ? 0 : Math.sin(wall / 450 + phase);
                            g.save();
                            g.fillStyle = "#ffda84";
                            for (const side of [-1, 1]) {
                                const x = Math.round(head.x + side * (sp.w / 2 + 1));
                                const y = Math.round(head.y + 5 + side * (3 + pulse));
                                g.globalAlpha = 0.65 + side * pulse * 0.3;
                                g.fillRect(x - 1, y, 3, 1);
                                g.fillRect(x, y - 1, 1, 3);
                            }
                            g.restore();
                        }
                        if (bed && bedAt) {
                            blit(bed, bedAt.x, bedAt.y);
                            wear(bedAt.x, bedAt.y);
                            targets.current.push({ id: w.id, left: bedAt.x, top: bedAt.y, width: bed.w, height: bed.h });
                            return;
                        }
                        const left = w.x * TILE - sp.w / 2;
                        const top = w.y * TILE - sp.h + (!motion && doing && w.arrived ? antic(doing.act, tick) : 0) + (pose === "sleep" ? 1 - breath : 0);
                        if (squash) {
                            g.save();
                            g.translate(head.x, w.y * TILE);
                            if (motion) {
                                g.translate(motion.dx, motion.dy - sp.h / 2);
                                g.rotate(motion.tilt);
                                g.translate(0, sp.h / 2);
                            }
                            g.scale(squash.x, squash.y);
                            g.translate(-head.x, -w.y * TILE);
                        }
                        blit(sp, left, top);
                        targets.current.push({ id: w.id, left: Math.round(left), top: Math.round(top), width: sp.w, height: sp.h });
                        if (hat) {
                            const above = pose === "work" ? (chibi.above ?? 0) : 0;
                            const bounds = drawHat(g, hat, chibi.frame(pose, beat % 8, facing).slice(above), Math.round(left), Math.round(top) + above, stateRef.current.dark);
                            targets.current.push({ id: w.id, ...bounds });
                        }
                        wear(left, top);
                        if (squash) {
                            g.restore();
                            if (motion) drawParticles(g, motion.particles, head.x, w.y * TILE);
                            if (squash.burst) {
                                const r = Math.round(squash.burst * 7);
                                g.fillStyle = "#ffdc62";
                                for (const side of [-1, 1]) {
                                    const x = Math.round(head.x) + side * (6 + r);
                                    const y = Math.round(head.y) - r + side * 2;
                                    g.fillRect(x, y, 1, 1);
                                    if (r < 6) {
                                        g.fillRect(x - 1, y, 3, 1);
                                        g.fillRect(x, y - 1, 1, 3);
                                    }
                                }
                            }
                        } else if (doing) drawHeld(g, doing, w.x * TILE, w.y * TILE, tick, w.arrived);
                        if (!desk) carry?.();
                    },
                });
            }
            if (comment) overhead.push(comment);
        }
        things.sort((a, b) => a.y - b.y).forEach((th) => th.draw());
        const lighting = stateRef.current.office.lighting[stateRef.current.dark ? "dark" : "light"];
        if (lighting) {
            // only over what is drawn, so windows keep showing the sky
            g.globalCompositeOperation = "source-atop";
            g.fillStyle = lighting;
            g.fillRect(0, 0, artW, artH);
            g.globalCompositeOperation = "source-over";
        }
        if (!editing && stateRef.current.dark) drawLights(g, layout, lights);
        if (gauge) drawMotes(g, gauge, wall, still);
        if (beacons.length) drawRedAlert(g, layout, quotaAt, wall, still, stateRef.current.dark);
        labels.current.length = 0;
        if (!editing) drawFlights(g, layout, heads, wall, overhead);
        // overhead text is drawn crisp for the settled scale; a pinch in between would balloon it, so it waits
        if (!roomEl.current?.hasAttribute("data-zooming")) overhead.forEach((d) => d());
        if (editing) {
            drawEditOverlay(g, layout, selected, problems, gh, cg);
        }
    }

    /** Messages under way between agents; what is said about them goes on top with the other overhead text. */
    function drawFlights(g: CanvasRenderingContext2D, l: Layout, heads: ReadonlyMap<string, Pt>, wall: number, overhead: (() => void)[]) {
        const floor = doorFloorPoint(l);
        const door = { x: floor.x * TILE, y: (floor.y - 1) * TILE };
        const size = badgeSize();
        for (const flight of stateRef.current.officeLive.flights) {
            const at = flightPhase(flight.at, wall);
            const ends = at && flightEnds(flight, heads, door);
            if (!ends) continue;
            const spot = drawFlight(g, flight.kind, ends.from, ends.to, at, wall, reducedMotion.current);
            if (at.phase === "fly") {
                // under the cargo when it flies along the top of the room
                const away = 8 + size / scale;
                if (!tiny()) overhead.push(() => overText(g, flight.label, spot.x, spot.y < 2 * away ? spot.y + away : spot.y - away, size, 1, true));
            } else if (ends.met) {
                const rise = Math.min(1, at.t * 6);
                overhead.push(() => overText(g, REACTION[flight.kind], ends.to.x, ends.to.y - 5 - (rise * BADGE_H * size) / scale, size * 1.1, at.t > 0.8 ? (1 - at.t) * 5 : rise, true));
            }
        }
    }

    /** Zoomed out so far (a phone showing the whole room) that badges are only an icon. */
    function tiny() {
        return scale < 2 * dpr;
    }

    /** Text size of badges and flight labels, in device pixels. */
    function badgeSize() {
        return Math.max((tiny() ? 6 : 10) * dpr, scale * 2.6);
    }

    /** Overhead text in device pixels (crisp at any zoom), centered on art point (x, y), with an icon in front if given,
     *  or a collectible, drawn larger, after it. */
    function overText(g: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, alpha: number, pill: boolean, speakerId?: string, icon?: Sprite, collectible = false) {
        const { tokens: tk } = stateRef.current;
        const shown = bubbleLabel(text, tk.textCase);
        g.save();
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.globalAlpha = alpha;
        g.imageSmoothingEnabled = false;
        const measured = measureBubbleText(g, shown, size, tk.font);
        g.textAlign = "center";
        g.textBaseline = "middle";
        const dx = Math.round(x * scale);
        const dy = Math.round(y * scale);
        // whole device pixels per art pixel
        const iconPx = icon ? Math.max(1, Math.round((size * (collectible ? 1.5 : 0.8)) / icon.h)) : 0;
        const iconW = icon ? icon.w * iconPx + (shown ? Math.round(size * (collectible ? 0.3 : 0.4)) : 0) : 0;
        const w = pill ? Math.ceil(measured) + iconW + Math.round(size * 0.9) : size;
        const h = Math.max(Math.round(size * 1.5), collectible && icon ? icon.h * iconPx + Math.round(size * 0.4) : 0);
        if (speakerId) {
            // Reserve the CSS maximum for session bubbles without reading DOM layout every frame.
            const blocked = (x: number, y: number, width: number, height: number) =>
                Math.abs(x - dx) < (width + w) / 2 + 4 * dpr && Math.abs(y - dy) < (height + h) / 2 + 4 * dpr;
            if (dx < w / 2 || dx + w / 2 > g.canvas.width || dy < h / 2 ||
                labels.current.some((l) => blocked(l.x, l.y, l.w, l.h)) ||
                targets.current.some((a) => a.id !== speakerId && blocked((a.left + a.width / 2) * scale, (a.top + a.height / 2) * scale, a.width * scale, a.height * scale)) ||
                walkers.current.some((a) => bubbleEls.current.has(a.id) && blocked(a.x * TILE * scale, (a.y * TILE - 20) * scale - 12 * dpr, 190 * dpr, 32 * dpr + 12 * scale))) {
                g.restore();
                return;
            }
        }
        labels.current.push({ x: dx, y: dy, w, h });
        if (pill) {
            const b = Math.max(1, Math.round(scale / 2));
            g.fillStyle = tk.bubbleEdge;
            g.fillRect(dx - w / 2 - b, dy - h / 2, w + 2 * b, h);
            g.fillRect(dx - w / 2, dy - h / 2 - b, w, h + 2 * b);
            g.fillStyle = tk.bubble;
            g.fillRect(dx - w / 2, dy - h / 2, w, h);
        } else {
            g.lineWidth = Math.max(2, size / 4);
            g.strokeStyle = tk.bubble;
            g.strokeText(shown, dx, dy + 1);
        }
        g.fillStyle = tk.ink;
        g.fillText(shown, dx + (collectible ? -iconW : iconW) / 2, dy + 1);
        if (icon) {
            const left = collectible ? dx + w / 2 - size * 0.45 - icon.w * iconPx : dx - w / 2 + size * 0.45;
            g.imageSmoothingEnabled = false;
            g.drawImage(icon.img, Math.round(left), Math.round(dy - (icon.h * iconPx) / 2), icon.w * iconPx, icon.h * iconPx);
        }
        g.restore();
    }

    /** A working agent's recent tool calls, rising from its head and fading. */
    function drawPuffs(g: CanvasRenderingContext2D, list: readonly ToolPuff[], x: number, top: number) {
        const at = Date.now();
        const size = Math.max(10 * dpr, scale * 2.6);
        // each newer puff pushes the older ones up a step, so a burst reads as a rising stream
        const step = (size * 1.5 + 4 * dpr) / scale;
        list.forEach((p, i) => {
            const m = puffAt(at - p.at);
            const newer = list.slice(i + 1).filter((n) => at - n.at >= 0).length;
            if (m) overText(g, p.label, x, top - 6 + m.dy - newer * step, size, m.alpha * (newer ? 0.85 : 1), true);
        });
    }

    /** z's drifting up from a sleeping agent. */
    function drawZzz(g: CanvasRenderingContext2D, x: number, top: number, ms: number) {
        const base = Math.max(13 * dpr, scale * 4.2);
        const { ink, bubble } = stateRef.current.tokens;
        g.save();
        g.setTransform(1, 0, 0, 1, 0, 0);
        // drawn, not typed: no pixel font has a z that still reads as one this small
        for (const z of zzzAt(ms)) {
            const px = Math.max(1, Math.round((base * z.size) / 7));
            const left = Math.round((x + z.dx) * scale - 2.5 * px);
            const y = Math.round((top + 2 + z.dy) * scale - 2.5 * px);
            g.globalAlpha = z.alpha;
            for (const [color, edge] of [[bubble, Math.max(1, Math.round(px * 0.75))], [ink, 0]] as const) {
                g.fillStyle = color;
                for (const [dx, dy, w] of ZED) g.fillRect(left + dx * px - edge, y + dy * px - edge, w * px + 2 * edge, px + 2 * edge);
            }
        }
        g.restore();
    }

    function drawItemBox(g: CanvasRenderingContext2D, kind: ItemKind, col: number, row: number, fill: string | null, stroke: string, rot = 0) {
        const px = 1 / scale; // one device pixel
        const f = sizeOf({ kind, rot });
        // around the appliance itself, above the front of its counter
        const [x, y, w, h] = [col * TILE, (row - (f.onCounter ? RISE : 0)) * TILE, f.w * TILE, f.h * TILE];
        if (fill) {
            g.fillStyle = fill;
            g.fillRect(x, y, w, h);
        }
        const b = 2 * px;
        g.fillStyle = stroke;
        g.fillRect(x, y, w, b);
        g.fillRect(x, y + h - b, w, b);
        g.fillRect(x, y, b, h);
        g.fillRect(x + w - b, y, b, h);
    }

    /** Edit mode: a tile grid, empty tiles you can paint into, the selection, the preview and what can't be reached. */
    function drawEditOverlay(g: CanvasRenderingContext2D, l: Layout, selected: string | null, problems: ReturnType<typeof problemsOf>, gh: Ghost | null, cg: ChairGhost | null) {
        const px = 1 / scale; // one device pixel
        g.fillStyle = "rgba(127, 127, 140, 0.16)";
        for (let r = 0; r < l.rows; r++) for (let c = 0; c < l.cols; c++) if (tileAt(l, c, r) === VOID && !wallRises(l, c, r)) g.fillRect(c * TILE, r * TILE, TILE, TILE);
        g.fillStyle = "rgba(0, 0, 0, 0.14)";
        for (let c = 1; c < l.cols; c++) g.fillRect(c * TILE, 0, px, l.rows * TILE);
        for (let r = 1; r < l.rows; r++) g.fillRect(0, r * TILE, l.cols * TILE, px);
        const bad = new Set(problems.flatMap((p) => (p.kind === "unreachable" ? p.itemIds : [])));
        for (const it of l.items) if (bad.has(it.id)) drawItemBox(g, it.kind, it.col, it.row, "rgba(230, 40, 70, 0.28)", "#e6284a", it.rot);
        const sel = selected ? l.items.find((i) => i.id === selected) : undefined;
        if (sel && !gh?.movingId) drawItemBox(g, sel.kind, sel.col, sel.row, null, "#3b82f6", sel.rot);
        if (gh) drawItemBox(g, gh.kind, gh.col, gh.row, gh.ok ? "rgba(40, 200, 120, 0.22)" : "rgba(230, 40, 70, 0.3)", gh.ok ? "#22a86a" : "#e6284a", gh.rot);
        if (cg) {
            if (cg.desk) {
                const ok = cg.chair !== null;
                drawItemBox(g, cg.desk.kind, cg.desk.col, cg.desk.row, ok ? "rgba(40, 200, 120, 0.22)" : "rgba(230, 40, 70, 0.24)", ok ? "#22a86a" : "#e6284a");
            } else {
                drawItemBox(g, "plant", cg.col, cg.row, "rgba(230, 40, 70, 0.24)", "#e6284a");
            }
        }
    }

    /** The art tile under a pointer (may be outside the room). */
    const tileOf = (e: { clientX: number; clientY: number }) => {
        return clientToTile(e, cv.current!.getBoundingClientRect(), layout.cols, layout.rows);
    };

    // edit gestures: painting, placing and dragging furniture claim the pointer before the camera sees it; a press on
    // empty floor with the move tool still pans
    const editRef = useRef({ draft, tool, edit, settle, setSelected, tileOf });
    editRef.current = { draft, tool, edit, settle, setSelected, tileOf };
    useEffect(() => {
        const el = wrap.current;
        if (!el || !editing) return;
        let gesture: { id: number; last: { col: number; row: number }; moved: boolean; grab?: { item: Item; dc: number; dr: number } } | null = null;
        const tileFor = (tl: Tool): number | null => (tl.kind === "paint" ? tl.tile : null);
        const previewAt = (e: PointerEvent) => {
            const { draft: d, tool: tl, tileOf: to } = editRef.current;
            if (!d) {
                ghost.current = null;
                chairGhost.current = null;
                return;
            }
            const at = to(e);
            const { col } = at;
            const row = tl.kind === "place" ? rowAt(d, tl.item, col, at.row) : at.row;
            if (tl.kind === "place") {
                chairGhost.current = null;
                ghost.current = { kind: tl.item, col, row, ok: fits(d, tl.item, col, row), finish: tl.finish, skin: tl.skin };
            } else if (tl.kind === "chair") {
                ghost.current = null;
                chairGhost.current = { chair: tl.chair, desk: deskAtTile(d, col, row), col, row };
            } else {
                ghost.current = null;
                chairGhost.current = null;
            }
        };
        const onDown = (e: PointerEvent) => {
            if (!(e.target instanceof HTMLCanvasElement) || (e.pointerType === "mouse" && e.button !== 0) || gesture) return;
            const { draft: d, tool: tl, edit: ed, setSelected: sel, tileOf: to } = editRef.current;
            if (!d) return;
            const at = to(e);
            if (tl.kind === "move") {
                const it = itemAtPoint(d, at.x, at.y);
                sel(it?.id ?? null);
                if (!it) return; // let the camera pan
                gesture = { id: e.pointerId, last: at, moved: false, grab: { item: it, dc: at.col - it.col, dr: at.row - it.row } };
            } else if (tl.kind === "place" || tl.kind === "chair") {
                gesture = { id: e.pointerId, last: at, moved: false };
                previewAt(e);
            } else {
                const tile = tileFor(tl)!;
                ed(paintTile(d, at.col, at.row, tile), false, false);
                gesture = { id: e.pointerId, last: at, moved: false };
            }
            e.stopPropagation();
        };
        const onMove = (e: PointerEvent) => {
            const { draft: d, tool: tl, edit: ed, tileOf: to } = editRef.current;
            if (!gesture) {
                if (e.pointerType === "mouse" && el.contains(e.target as Node)) previewAt(e);
                return;
            }
            if (e.pointerId !== gesture.id || !d) return;
            const at = to(e);
            if (at.col === gesture.last.col && at.row === gesture.last.row) return;
            gesture.moved = true;
            if (gesture.grab) {
                const { item, dc, dr } = gesture.grab;
                const col = at.col - dc;
                const row = at.row - dr;
                ghost.current = { kind: item.kind, col, row, ok: fits(d, item.kind, col, row, item.id, item.rot), movingId: item.id, rot: item.rot, finish: item.finish, skin: item.skin };
            } else if (tl.kind === "place" || tl.kind === "chair") {
                previewAt(e);
            } else {
                let next = d;
                for (const p of lineTiles(gesture.last, at)) next = paintTile(next, p.col, p.row, tileFor(tl)!);
                ed(next, true, false);
            }
            gesture.last = at;
        };
        const onUp = (e: PointerEvent) => {
            if (!gesture || e.pointerId !== gesture.id) return;
            const { draft: d, tool: tl, edit: ed, settle: st, setSelected: sel } = editRef.current;
            const g0 = gesture;
            gesture = null;
            if (!d) return;
            if (tl.kind === "paint" && !g0.grab) return st();
            if (g0.grab && ghost.current?.movingId) {
                const gh = ghost.current;
                ed(moveItem(d, g0.grab.item.id, gh.col, gh.row));
            } else if (tl.kind === "place" && ghost.current) {
                const gh = ghost.current;
                const next = placeItem(d, gh.kind, gh.col, gh.row, gh.finish, gh.skin);
                ed(next);
                const added = next.items.find((i) => !d.items.some((o) => o.id === i.id));
                if (added) sel(added.id);
            } else if (tl.kind === "chair" && chairGhost.current?.desk) {
                const target = chairGhost.current.desk;
                ed(setDeskChair(d, target.id, tl.chair));
                sel(target.id);
            }
            ghost.current = e.pointerType === "mouse" ? ghost.current : null;
            chairGhost.current = e.pointerType === "mouse" ? chairGhost.current : null;
            if (g0.grab) ghost.current = null;
        };
        const onLeave = () => {
            if (!gesture) {
                ghost.current = null;
                chairGhost.current = null;
            }
        };
        el.addEventListener("pointerdown", onDown, { capture: true });
        el.addEventListener("pointerleave", onLeave);
        window.addEventListener("pointermove", onMove);
        window.addEventListener("pointerup", onUp);
        window.addEventListener("pointercancel", onUp);
        return () => {
            ghost.current = null;
            chairGhost.current = null;
            el.removeEventListener("pointerdown", onDown, { capture: true });
            el.removeEventListener("pointerleave", onLeave);
            window.removeEventListener("pointermove", onMove);
            window.removeEventListener("pointerup", onUp);
            window.removeEventListener("pointercancel", onUp);
        };
    }, [editing]);
    useEffect(() => {
        if (tool.kind !== "place") ghost.current = null;
        if (tool.kind !== "chair") chairGhost.current = null;
    }, [tool]);

    const shownSession = shown ? sessionOf.get(shown.sessionId ?? shown.lastSessionId ?? "") : undefined;
    const pressed = useRef<string | null | undefined>(undefined);
    const agentAt = (e: React.MouseEvent<HTMLCanvasElement>) =>
        editing || publicView ? null : agentAtPoint(targets.current, { x: e.clientX, y: e.clientY }, e.currentTarget.getBoundingClientRect(), artW, artH);
    // Keep the person under the initial press even if they walk away before the click.
    const onClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
        const id = pressed.current === undefined ? agentAt(e) : pressed.current;
        pressed.current = undefined;
        if (editing || publicView) return;
        if (id) openAgent(id);
        // the second click of a double click: the agent has already moved from under it
        else if (e.detail < 2) closeAgent();
    };
    const deskTags = editing ? layout.items.filter((i) => isDeskKind(i.kind) && i.project) : [];
    const currentEntry = useMemo(() => entryDoor(layout), [layout]);
    const showEntryTag = editing && layout.items.filter((i) => isDoorKind(i.kind)).length > 1 ? currentEntry : undefined;

    // the item open in the right-hand panel: desks and doors get their settings, anything else its details
    const activeItem = editable ? draft?.items.find((i) => i.id === selected) : undefined;
    // once out, the panel stays out (empty when nothing is selected); only its X puts it away
    const [panelOpen, setPanelOpen] = useState(false);
    useEffect(() => {
        if (activeItem) setPanelOpen(true);
    }, [activeItem]);
    const closePanel = () => {
        setPanelOpen(false);
        setSelected(null);
    };
    const activeDesk = activeItem && isDeskKind(activeItem.kind) ? activeItem : null;
    const activeDoor = activeItem && isDoorKind(activeItem.kind) ? activeItem : null;
    const activeOther = activeItem && !activeDesk && !activeDoor ? activeItem : null;
    const vars = {
        "--office-backdrop": tokens.backdrop,
        "--office-font": tokens.font,
        "--office-ink": tokens.ink,
        "--office-bubble": tokens.bubble,
        "--office-bubble-edge": tokens.bubbleEdge,
        "--office-alert": tokens.alert,
        "--office-alert-ink": tokens.alertInk,
        "--office-case": tokens.textCase,
    } as CSSProperties;

    // the canvas can't be read out, so its name says what the sirens or the gauge show
    const quotaText = [quota.exhausted && t("usageAtLimit"), quota.underused7d && t("usageWeeklySpare")].filter(Boolean);

    return (
        <div className={`office-shell ${fill ? "office-fill" : ""}`} style={{ "--office-dock-h": `${dockH}px` } as CSSProperties}>
            <div
                className="office"
                style={vars}
                ref={wrap}
                data-style={office.id}
                data-bubble={tokens.bubbleShape}
                data-editing={editing ? "" : undefined}
                data-tool={editing ? tool.kind : undefined}
                data-testid="office"
                onDoubleClick={() => {
                    if (editing || shownAgent) return;
                    // still on the way back from a close-up: go on to the whole room
                    if (focus.current) return void (focus.current = { ...focus.current, saved: null });
                    halt.current();
                    live.current.cam = null;
                    setCam(null);
                }}
                onClick={(e) => {
                    // the sky around the room
                    if (e.target === e.currentTarget && e.detail < 2) closeAgent();
                }}
                onClickCapture={(e) => {
                    // the end of a drag is not a click on whatever is under the pointer
                    if (!dragged.current) return;
                    dragged.current = false;
                    e.stopPropagation();
                }}
            >
                <canvas ref={outsideCv} className="office-outside" width={Math.max(1, Math.round(page.w * dpr))} height={Math.max(1, Math.round(page.h * dpr))} aria-hidden />
                <div className="office-room" ref={roomEl} style={{ width: (artW * scale) / dpr, height: (artH * scale) / dpr }}>
                    <div className="office-zoom-ground" ref={zoomGround} aria-hidden style={{ transform: `scale(${scale / dpr})` }} />
                    <canvas
                        ref={cv}
                        width={artW * scale}
                        height={artH * scale}
                        style={{ width: "100%", height: "100%" }}
                        onPointerDown={(e) => {
                            pressed.current = agentAt(e);
                        }}
                        onPointerCancel={() => { pressed.current = undefined; }}
                        onClick={onClick}
                        onMouseMove={(e) => setHovered(agentAt(e))}
                        onMouseLeave={() => setHovered(null)}
                        data-hover={hovered && !editing && !publicView ? "" : undefined}
                        aria-label={[t("officeTitle"), ...quotaText].join(" · ")}
                        role="img"
                    />
                    {bubbles.map((b) => (
                        <button
                            key={b.agentId}
                            type="button"
                            className="office-bubble"
                            data-kind={b.kind}
                            ref={(el) => {
                                if (el) bubbleEls.current.set(b.agentId, el);
                                else bubbleEls.current.delete(b.agentId);
                            }}
                            onClick={() => !publicView && openAgent(b.agentId)}
                        >
                            {BUBBLE_ICON[b.kind] && <span className="office-bubble-icon">{BUBBLE_ICON[b.kind]}</span>}
                            <span className="office-bubble-text">{b.text}</span>
                        </button>
                    ))}
                    {deskTags.map((d) => {
                        const text = deskTagText(d.project, machines);
                        if (!text) return null;
                        return (
                            <span key={d.id} className="office-tag" style={{ left: ((d.col + FOOTPRINT[d.kind].w / 2) * TILE * scale) / dpr, top: ((d.row + FOOTPRINT[d.kind].h) * TILE * scale) / dpr }}>
                                {text}
                            </span>
                        );
                    })}
                    {showEntryTag && (
                        <span
                            className="office-tag"
                            style={{
                                left: ((showEntryTag.col + FOOTPRINT[showEntryTag.kind].w / 2) * TILE * scale) / dpr,
                                top: ((showEntryTag.row + FOOTPRINT[showEntryTag.kind].h) * TILE * scale) / dpr,
                            }}
                        >
                            {t("officeEntryDoor")}
                        </span>
                    )}
                </div>
                {editable && !editing && settings && (
                    <div className="office-corner" data-no-camera="">
                        <button type="button" className="icon-btn office-edit-btn" aria-label={t("officeEdit")} title={t("officeEdit")} onClick={startEdit} data-testid="office-edit">
                            <IconPencil size={18} />
                        </button>
                    </div>
                )}
                {editing && draft && (
                    <div className="office-dock" ref={dock} data-no-camera="">
                        <OfficeEditBar
                            layout={draft}
                            kit={kit}
                            scheme={scheme}
                            styleId={office.id}
                            onStyle={pickStyle}
                            tool={tool}
                            onTool={setTool}
                            selected={draft.items.find((i) => i.id === selected) ?? null}
                            onEdit={(next) => {
                                edit(next);
                                setSelected((id) => (id && next.items.some((i) => i.id === id) ? id : null));
                            }}
                            canUndo={history.length > 0}
                            onUndo={undo}
                            problems={problems}
                            saving={saving}
                            onCancel={requestExit}
                            onSave={() => void saveDraft()}
                        />
                    </div>
                )}
            </div>
            {editing && confirmExit && (
                <Dialog title={t("officeExitTitle")} onClose={() => setConfirmExit(false)} testId="office-exit-confirm">
                    <p className="dialog-text">{t("officeExitText")}</p>
                    {problems.length > 0 && <p className="dialog-hint">{t("officeExitFix")}</p>}
                    <div className="dialog-actions dialog-actions-stack">
                        <button type="button" className="btn" onClick={() => setConfirmExit(false)} data-testid="office-exit-keep">
                            {t("officeKeepEditing")}
                        </button>
                        <button
                            type="button"
                            className="btn"
                            onClick={() => {
                                setConfirmExit(false);
                                stopEdit();
                            }}
                            data-testid="office-exit-discard"
                        >
                            {t("officeExitDiscard")}
                        </button>
                        <button type="button" className="btn btn-primary" disabled={saving || problems.length > 0} onClick={() => void saveDraft()} data-testid="office-exit-save">
                            {t("officeSaveExit")}
                        </button>
                    </div>
                </Dialog>
            )}
            {shown && !publicView && (
                <AgentPanel
                    key={dismissalKey(shown)}
                    onFire={() => fireAgent(shown)}
                    mythic={shown.isMythicWaifu}
                    agentId={shown.id}
                    sessionId={shownSession?.id ?? null}
                    harness={shown.harness}
                    look={lookOf(shown)}
                    mood={shownSession ? agentMood(shown, shownSession, isAsleep(shown, shownSession, clock)) : "resting"}
                    phone={phone}
                    bag={inventory.bags[bagKey(shown)]}
                    onToggleItem={(item) => inventory.change((bags) => toggleHeld(bags, bagKey(shown), item, Date.now()))}
                    accessory={accessoryOf(bagKey(shown), inventory.bags[bagKey(shown)])}
                    onToggleAccessory={() => inventory.change((bags) => toggleAccessory(bags, bagKey(shown), Date.now()))}
                    onRerollAccessory={() => {
                        // one roll, however often the change is applied
                        const at = Math.random();
                        inventory.change((bags) => rerollAccessory(bags, bagKey(shown), at, Date.now()));
                    }}
                    stay={() => stayOf(shown, shownSession, departed.current.has(shown.id), Date.now())}
                    onClose={closeAgent}
                />
            )}
            {activeDesk && (
                <OfficeDeskPanel
                    desk={activeDesk}
                    mode="edit"
                    saving={saving}
                    onApply={(project) => {
                        if (editing && draft) {
                            const merge = lastDeskEdit.current === activeDesk.id;
                            edit(setDeskProject(draft, activeDesk.id, project), merge);
                            lastDeskEdit.current = activeDesk.id;
                        }
                    }}
                    onChair={(chair) => {
                        if (editing && draft) edit(setDeskChair(draft, activeDesk.id, chair));
                    }}
                    onRemove={
                        editing && draft
                            ? () => {
                                  edit(removeItem(draft, activeDesk.id));
                                  setSelected(null);
                              }
                            : undefined
                    }
                    onClose={closePanel}
                />
            )}
            {editing && editable && panelOpen && !activeItem && <OfficeEmptyPanel onClose={closePanel} />}
            {activeOther && (
                <OfficeItemPanel
                    item={activeOther}
                    name={office.catalog.find((e) => e.skin === activeOther.skin)?.name}
                    mode="edit"
                    onRemove={
                        editing && draft
                            ? () => {
                                  edit(removeItem(draft, activeOther.id));
                                  setSelected(null);
                              }
                            : undefined
                    }
                    onRotate={editing && draft && canRotate(activeOther.kind) ? () => edit(rotateItem(draft, activeOther.id)) : undefined}
                    onFinish={editing && draft ? (finish) => edit(setCounterFinish(draft, activeOther.id, finish)) : undefined}
                    onClose={closePanel}
                />
            )}
            {activeDoor && (
                <OfficeDoorPanel
                    door={activeDoor}
                    isEntry={currentEntry?.id === activeDoor.id}
                    mode="edit"
                    saving={saving}
                    canRemove={editing && draft ? canRemoveItem(draft, activeDoor.id) : false}
                    onSetEntry={() => {
                        if (editing && draft) edit(setEntryDoor(draft, activeDoor.id));
                    }}
                    onRemove={
                        editing && draft && canRemoveItem(draft, activeDoor.id)
                            ? () => {
                                  edit(removeItem(draft, activeDoor.id));
                                  setSelected(null);
                              }
                            : undefined
                    }
                    onClose={closePanel}
                />
            )}
        </div>
    );
}
