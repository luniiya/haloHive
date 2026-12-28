// The Hive dresses up for what is being celebrated: Everything here follows from the date,
// the layout and the agents' ids, so two screens match.

export const SEASONS = ["none", "newyear", "aprilfools", "pride", "halloween", "xmas", "hinamatsuri", "mikuday", "piday", "sealday", "spaceday", "catday"] as const;
export type Season = (typeof SEASONS)[number];

// one-day events, checked before the month-long ones. [month, day]
const DAY_EVENTS: [number, number, Season][] = [
    [3, 3, "hinamatsuri"],
    [3, 9, "mikuday"],
    [3, 14, "piday"],
    [3, 22, "sealday"],
    [4, 1, "aprilfools"],
    [4, 12, "spaceday"],
    [7, 20, "spaceday"],
    [8, 8, "catday"],
    [8, 31, "mikuday"],
];

export function seasonFor(d: Date): Season {
    const m = d.getMonth() + 1;
    const day = d.getDate();
    if ((m === 12 && day === 31) || (m === 1 && day <= 2)) return "newyear";
    for (const [em, ed, id] of DAY_EVENTS) if (m === em && day === ed) return id;
    if (m === 12) return "xmas";
    if (m === 10) return "halloween";
    if (m === 6) return "pride";
    return "none";
}

/** `?event=xmas` in the address shows that event on this screen, to look at it out of season (as on the site). */
export const previewSeason = (search: string): Season | null => {
    const asked = new URLSearchParams(search).get("event");
    return SEASONS.find((s) => s === asked) ?? null;
};

export type Hat = "santa" | "elf" | "antlers" | "witch" | "pumpkin" | "horns" | "party" | "crown" | "rainbow" | "propeller" | "bow" | "twintails" | "glasses" | "halo" | "helmet" | "catEars";

const WARDROBE: Record<Season, readonly Hat[]> = {
    none: [],
    xmas: ["santa", "santa", "elf", "antlers"],
    halloween: ["witch", "witch", "pumpkin", "horns"],
    newyear: ["party", "party", "crown"],
    pride: ["rainbow"],
    aprilfools: ["propeller"],
    hinamatsuri: ["bow"],
    mikuday: ["twintails"],
    piday: ["glasses"],
    sealday: ["halo"],
    spaceday: ["helmet"],
    catday: ["catEars"],
};

/** Out of 100: how likely an agent is to dress up on a given day. */
export const HAT_CHANCE = 45;

export function hash(s: string): number {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
    return (h ^ (h >>> 15)) >>> 0;
}

/** What `agentId` wears today, if anything: it makes up its mind once a day. */
export function hatFor(season: Season, agentId: string, now: Date): Hat | null {
    const hats = WARDROBE[season];
    if (!hats.length) return null;
    const roll = hash(`hat:${agentId}:${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`);
    return roll % 100 < HAT_CHANCE ? hats[(roll >>> 8) % hats.length]! : null;
}
