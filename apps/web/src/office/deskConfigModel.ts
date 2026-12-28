// Pure logic for configuring a desk in The Hive: parsing/formatting a desk's (machine, path) target,
// finding a desk under a tile, and formatting labels for the room and side panel.

import type { MessageKey } from "@/i18n";
import type { MachineInfo } from "@/sessions/newSessionModel";
import { projectKey, projectName } from "@/sessions/projectsModel";
import { itemAt } from "./editorModel";
import { isDeskKind, isDoorKind, type ChairKind, type CounterFinish, type Item, type ItemKind, type Layout } from "./officeModel";

export const CHAIR_LABEL: Record<ChairKind, MessageKey> = {
    swivel: "officeChairSwivel",
    wooden: "officeChairWooden",
    library: "officeChairLibrary",
    task: "officeChairTask",
    mesh: "officeChairMesh",
    command: "officeChairCommand",
    racing: "officeChairRacing",
    throne: "officeChairThrone",
};

export const ITEM_LABEL: Record<ItemKind, MessageKey> = {
    desk: "officeItemDesk",
    itDesk: "officeItemItDesk",
    studyDesk: "officeItemStudyDesk",
    researchDesk: "officeItemResearchDesk",
    commsDesk: "officeItemCommsDesk",
    analystDesk: "officeItemAnalystDesk",
    securityDesk: "officeItemSecurityDesk",
    tradingDesk: "officeItemTradingDesk",
    videoDesk: "officeItemVideoDesk",
    executiveDesk: "officeItemExecutiveDesk",
    ceo_desk: "officeItemCeoDesk",
    sofa: "officeItemSofa",
    table: "officeItemTable",
    plant: "officeItemPlant",
    tallPlant: "officeItemTallPlant",
    shelf: "officeItemShelf",
    painting: "officeItemPainting",
    clock: "officeItemClock",
    window: "officeItemWindow",
    door: "officeItemDoor",
    elevator: "officeItemElevator",
    coffee: "officeItemCoffee",
    bin: "officeItemBin",
    board: "officeItemBoard",
    partition: "officeItemPartition",
    cushion: "officeItemCushion",
    printer: "officeItemPrinter",
    aquarium: "officeItemAquarium",
    rack: "officeItemRack",
    fridge: "officeItemFridge",
    vending: "officeItemVending",
    boba: "officeItemBoba",
    snackTable: "officeItemSnackTable",
    tv: "officeItemTv",
    pingpong: "officeItemPingpong",
    treadmill: "officeItemTreadmill",
    weights: "officeItemWeights",
    arcade: "officeItemArcade",
    toaster: "officeItemToaster",
    microwave: "officeItemMicrowave",
    lamp: "officeItemLamp",
    lavaLamp: "officeItemLavaLamp",
    mushroomLamp: "officeItemMushroomLamp",
    moonLamp: "officeItemMoonLamp",
    lantern: "officeItemLantern",
    starLamp: "officeItemStarLamp",
    plasma_orb: "officeItemPlasmaOrb",
    sunset_lamp: "officeItemSunsetLamp",
    crystal_obelisk: "officeItemCrystalObelisk",
    neon_pillar: "officeItemNeonPillar",
    jellyfish_lamp: "officeItemJellyfishLamp",
    centerpiece: "officeItemCenterpiece",
    counter: "officeItemCounter",
    espresso: "officeItemEspresso",
    mugs: "officeItemMugs",
    pastries: "officeItemPastries",
};

export const FINISH_LABEL: Record<CounterFinish, MessageKey> = {
    white: "officeFinishWhite",
    slate: "officeFinishSlate",
    oak: "officeFinishOak",
};

export type DeskTarget = { machineId: string; path: string };

/** Splits a stored desk `project` key (`machineId\0path`) into its machine and path, or null when unassigned. */
export function parseDeskTarget(project: string | null | undefined): DeskTarget | null {
    if (!project) return null;
    const sep = project.indexOf("\u0000");
    if (sep <= 0) return null;
    const machineId = project.slice(0, sep).trim();
    const path = project.slice(sep + 1).trim();
    if (!machineId || !path) return null;
    return { machineId, path };
}

/** Human-readable summary of a desk's assignment for tags and headers. */
export function deskSummary(project: string | null | undefined, machines: readonly MachineInfo[]): { folder: string; path: string; machineId: string; machineName: string | null } | null {
    const target = parseDeskTarget(project);
    if (!target) return null;
    const machine = machines.find((m) => m.id === target.machineId) ?? null;
    return {
        folder: projectName(target.path),
        path: target.path,
        machineId: target.machineId,
        machineName: machine?.host ?? null,
    };
}

/** The desk item covering `(col, row)`, or null when the tile has no desk. */
export function deskAtTile(layout: Layout, col: number, row: number): Item | null {
    const hit = itemAt(layout, col, row);
    return hit && isDeskKind(hit.kind) ? hit : null;
}


/** Short label painted under a desk on the canvas (folder name, plus machine name when known). */
export function deskTagText(project: string | null | undefined, machines: readonly MachineInfo[] = []): string | null {
    const s = deskSummary(project, machines);
    if (!s) return null;
    return s.machineName ? `${s.folder} · ${s.machineName}` : s.folder;
}

export type DeskProjectChoice = { key: string; name: string; host: string | null; machineId: string; path: string };

/**
 * The projects a desk can be given: the bookmarked ones (desks follow bookmarks, not loose folders). A desk still bound
 * to a folder that is no longer bookmarked keeps it as a last choice so the panel doesn't lie about it.
 */
export function deskProjectChoices(
    projects: readonly { machineId: string; path: string }[],
    deskProject: string | null | undefined,
    machines: readonly MachineInfo[],
): DeskProjectChoice[] {
    const host = (id: string) => machines.find((m) => m.id === id)?.host ?? null;
    const out = projects.map((p) => ({ key: projectKey(p.machineId, p.path), name: projectName(p.path), host: host(p.machineId), machineId: p.machineId, path: p.path }));
    const saved = parseDeskTarget(deskProject);
    if (saved) {
        const key = projectKey(saved.machineId, saved.path);
        if (!out.some((c) => c.key === key)) out.push({ key, name: projectName(saved.path), host: host(saved.machineId), machineId: saved.machineId, path: saved.path });
    }
    return out;
}
