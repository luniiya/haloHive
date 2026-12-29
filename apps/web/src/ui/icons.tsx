import type { SVGProps } from "react";

type P = SVGProps<SVGSVGElement> & { size?: number };

const base = ({ size = 18, ...rest }: P) => ({
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
    ...rest,
});

export const IconSidebar = (p: P) => (
    <svg {...base(p)}>
        <rect x="3.5" y="4.5" width="17" height="15" rx="3" />
        <path d="M9.5 4.5v15" />
    </svg>
);
export const IconSettings = (p: P) => (
    <svg {...base(p)}>
        <path d="M4 7h10M18 7h2M4 17h2M10 17h10" />
        <circle cx="16" cy="7" r="2" />
        <circle cx="8" cy="17" r="2" />
    </svg>
);
export const IconHourglass = (p: P) => (
    <svg {...base(p)}>
        <path d="M3 13a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v6a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1l0 -6" />
        <path d="M9 9a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v10a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1l0 -10" />
        <path d="M15 5a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v14a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1l0 -14" />
        <path d="M4 20h14" />
    </svg>
);
export const IconSignOut = (p: P) => (
    <svg {...base(p)}>
        <path d="M14 4.5h3.5a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H14" />
        <path d="M10 8l-4 4 4 4M6 12h9.5" />
    </svg>
);
export const IconBack = (p: P) => (
    <svg {...base(p)}>
        <path d="M14.5 6l-6 6 6 6" />
    </svg>
);
export const IconSend = (p: P) => (
    <svg {...base(p)}>
        <path d="M12 19V5M6 11l6-6 6 6" />
    </svg>
);
export const IconShield = (p: P) => (
    <svg {...base({ size: 14, ...p })}>
        <path d="M12 3.5l7 2.6v5.4c0 4.3-2.9 7.6-7 9-4.1-1.4-7-4.7-7-9V6.1l7-2.6z" />
    </svg>
);
export const IconChevron = (p: P) => (
    <svg {...base({ size: 14, ...p })}>
        <path d="M9.5 6l6 6-6 6" />
    </svg>
);
export const IconRetry = (p: P) => (
    <svg {...base({ size: 14, ...p })}>
        <path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3M4.5 4.5v3.5H8" />
    </svg>
);
export const IconBug = (p: P) => (
    <svg {...base(p)}>
        <rect x="8" y="7" width="8" height="13" rx="4" />
        <path d="M9.5 4.5 11 7M14.5 4.5 13 7M8 11H4M8 16l-3.5 2M16 11h4M16 16l3.5 2" />
    </svg>
);
export const IconBell = (p: P) => (
    <svg {...base(p)}>
        <path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z" />
        <path d="M10 20.5a2.2 2.2 0 0 0 4 0" />
    </svg>
);
export const IconMachine = (p: P) => (
    <svg {...base(p)}>
        <rect x="3.5" y="4.5" width="17" height="11.5" rx="2" />
        <path d="M9 20h6M12 16v4" />
    </svg>
);
export const IconPlus = (p: P) => (
    <svg {...base(p)}>
        <path d="M12 5v14M5 12h14" />
    </svg>
);
export const IconClose = (p: P) => (
    <svg {...base({ size: 14, ...p })}>
        <path d="M6 6l12 12M18 6L6 18" />
    </svg>
);
export const IconStop = (p: P) => (
    <svg {...base(p)}>
        <rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor" stroke="none" />
    </svg>
);
export const IconCaret = (p: P) => (
    <svg {...base({ size: 12, ...p })}>
        <path d="M7 10l5 5 5-5" />
    </svg>
);
export const IconMore = (p: P) => (
    <svg {...base(p)}>
        <circle cx="5.5" cy="12" r="1.2" fill="currentColor" stroke="none" />
        <circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none" />
        <circle cx="18.5" cy="12" r="1.2" fill="currentColor" stroke="none" />
    </svg>
);
export const IconFiles = (p: P) => (
    <svg {...base(p)}>
        <path d="M3.5 7.5a2 2 0 0 1 2-2h4l2 2h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z" />
    </svg>
);
export const IconGit = (p: P) => (
    <svg {...base(p)}>
        <circle cx="6.5" cy="6" r="2" />
        <circle cx="6.5" cy="18" r="2" />
        <circle cx="17.5" cy="8" r="2" />
        <path d="M6.5 8v8M17.5 10c0 4-4 4.5-9 6.5" />
    </svg>
);
export const IconAgents = (p: P) => (
    <svg {...base(p)}>
        <circle cx="9" cy="8" r="3" />
        <path d="M3.5 19c.6-3 2.8-4.5 5.5-4.5s4.9 1.5 5.5 4.5" />
        <circle cx="17" cy="9.5" r="2.2" />
        <path d="M16 14.6c2.4-.2 4 1.1 4.5 3.6" />
    </svg>
);
export const IconLog = (p: P) => (
    <svg {...base(p)}>
        <path d="M5 6h14M5 10h14M5 14h9M5 18h6" />
    </svg>
);
export const IconClock = (p: P) => (
    <svg {...base(p)}>
        <circle cx="12" cy="12" r="8.5" />
        <path d="M12 7.5V12l3 2" />
    </svg>
);
export const IconImage = (p: P) => (
    <svg {...base(p)}>
        <rect x="3.5" y="4.5" width="17" height="15" rx="2" />
        <circle cx="9" cy="9.5" r="1.6" />
        <path d="M20.5 15.5l-5-5-9 9" />
    </svg>
);
export const IconFile = (p: P) => (
    <svg {...base(p)}>
        <path d="M6 3.5h8l4.5 4.5v11a1.5 1.5 0 0 1-1.5 1.5H6A1.5 1.5 0 0 1 4.5 19V5A1.5 1.5 0 0 1 6 3.5z" />
        <path d="M14 3.5V8h4.5" />
    </svg>
);
export const IconTerminal = (p: P) => (
    <svg {...base(p)}>
        <rect x="3" y="4.5" width="18" height="15" rx="2" />
        <path d="M7 9.5l3 2.5-3 2.5M12.5 15h4.5" />
    </svg>
);
export const IconTrash = (p: P) => (
    <svg {...base(p)}>
        <path d="M4.5 7h15M10 7V5h4v2M6.5 7l1 12.5h9l1-12.5M10.5 11v5M13.5 11v5" />
    </svg>
);
export const IconSearch = (p: P) => (
    <svg {...base(p)}>
        <circle cx="11" cy="11" r="6.5" />
        <path d="M16 16l4 4" />
    </svg>
);
export const IconFolder = (p: P) => (
    <svg {...base(p)}>
        <path d="M3.5 7.5a2 2 0 012-2h4l2 2h7a2 2 0 012 2v7.5a2 2 0 01-2 2h-13a2 2 0 01-2-2z" />
    </svg>
);
export const IconBookmark = ({ filled, ...p }: P & { filled?: boolean }) => (
    <svg {...base(p)}>
        <path d="M6.5 4.5h11a1 1 0 011 1v14l-6.5-4-6.5 4v-14a1 1 0 011-1z" fill={filled ? "currentColor" : "none"} />
    </svg>
);
export const IconHive = (p: P) => (
    <svg {...base(p)}>
        <path d="M12 3.5l7.4 4.25v8.5L12 20.5l-7.4-4.25v-8.5z" />
        <path d="M12 9l2.6 1.5v3L12 15l-2.6-1.5v-3z" />
    </svg>
);
export const IconArchive = (p: P) => (
    <svg {...base(p)}>
        <rect x="3.5" y="4.5" width="17" height="4" rx="1" />
        <path d="M5 8.5V18a1.5 1.5 0 001.5 1.5h11A1.5 1.5 0 0019 18V8.5M10 12.5h4" />
    </svg>
);
export const IconUnarchive = (p: P) => (
    <svg {...base(p)}>
        <rect x="3.5" y="3.5" width="17" height="4" rx="1" />
        <path d="M5 7.5V19a1.5 1.5 0 001.5 1.5h11A1.5 1.5 0 0019 19V7.5M12 17v-6m-3 3 3-3 3 3" />
    </svg>
);
export const IconChat = (p: P) => (
    <svg {...base(p)}>
        <path d="M5 5.5h14a1.5 1.5 0 0 1 1.5 1.5v8.5a1.5 1.5 0 0 1-1.5 1.5H10l-4.5 3.5V17H5a1.5 1.5 0 0 1-1.5-1.5V7A1.5 1.5 0 0 1 5 5.5z" />
    </svg>
);
/** Two speech bubbles: the Chat tab (one bubble is a coding session). */
export const IconChats = (p: P) => (
    <svg {...base(p)}>
        <path d="M4 4.5h10a1.5 1.5 0 0 1 1.5 1.5v6a1.5 1.5 0 0 1-1.5 1.5H8.5L5 16v-2.5H4A1.5 1.5 0 0 1 2.5 12V6A1.5 1.5 0 0 1 4 4.5z" />
        <path d="M18.5 8.5H20a1.5 1.5 0 0 1 1.5 1.5v6a1.5 1.5 0 0 1-1.5 1.5h-1V20l-3.5-2.5H11A1.5 1.5 0 0 1 9.5 16v-.5" />
    </svg>
);
export const IconArrowDown = (p: P) => (
    <svg {...base(p)}>
        <path d="M12 5v14M6 13l6 6 6-6" />
    </svg>
);
export const IconUser = (p: P) => (
    <svg {...base(p)}>
        <circle cx="12" cy="8.5" r="3.5" />
        <path d="M5 19.5c.8-3.4 3.6-5 7-5s6.2 1.6 7 5" />
    </svg>
);
export const IconPalette = (p: P) => (
    <svg {...base(p)}>
        <path d="M12 3.5a8.5 8.5 0 1 0 0 17c1.2 0 1.8-.8 1.8-1.7 0-1.1-.9-1.4-.9-2.4 0-.9.7-1.6 1.6-1.6h2.1a3.9 3.9 0 0 0 3.9-3.9c0-4.1-3.8-7.4-8.5-7.4z" />
        <circle cx="7.8" cy="11" r="1" />
        <circle cx="10.5" cy="7.3" r="1" />
        <circle cx="15" cy="7.8" r="1" />
    </svg>
);
export const IconToggle = (p: P) => (
    <svg {...base(p)}>
        <rect x="3" y="7" width="18" height="10" rx="5" />
        <circle cx="16" cy="12" r="2.5" />
    </svg>
);
export const IconKey = (p: P) => (
    <svg {...base(p)}>
        <circle cx="8" cy="15" r="3.5" />
        <path d="M10.5 12.5L19 4M16 7l2.5 2.5M14 9l2 2" />
    </svg>
);
export const IconPlug = (p: P) => (
    <svg {...base(p)}>
        <path d="M9 3.5V8M15 3.5V8M6.5 8h11v3a5.5 5.5 0 0 1-11 0zM12 16.5v4" />
    </svg>
);
/** Send to back: the running task drops behind, the turn goes on (Ctrl+B). */
export const IconToBackground = (p: P) => (
    <svg {...base(p)}>
        <path d="M10 4.5h7.5a2 2 0 0 1 2 2V14a2 2 0 0 1-2 2H16" />
        <rect x="4.5" y="8" width="11.5" height="11.5" rx="2" />
    </svg>
);
export const IconBolt = (p: P) => (
    <svg {...base(p)}>
        <path d="M13 3.5L5.5 13.5H12l-1 7 7.5-10H12z" />
    </svg>
);
export const IconBrain = (p: P) => (
    <svg {...base(p)}>
        <ellipse cx="12" cy="6" rx="7" ry="2.5" />
        <path d="M5 6v12c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5V6M5 12c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5" />
    </svg>
);
export const IconGauge = (p: P) => (
    <svg {...base(p)}>
        <path d="M4.5 17a8 8 0 1 1 15 0" />
        <path d="M12 13l3.5-4" />
    </svg>
);
export const IconPulse = (p: P) => (
    <svg {...base(p)}>
        <path d="M3.5 12h4l2-5 4 10 2-5h5" />
    </svg>
);
export const IconInfo = (p: P) => (
    <svg {...base(p)}>
        <circle cx="12" cy="12" r="8.5" />
        <path d="M12 11v5.5M12 7.8v.2" />
    </svg>
);
export const IconList = (p: P) => (
    <svg {...base(p)}>
        <path d="M9 6.5h11M9 12h11M9 17.5h11M4.5 6.5h.5M4.5 12h.5M4.5 17.5h.5" />
    </svg>
);
export const IconLock = (p: P) => (
    <svg {...base(p)}>
        <rect x="5" y="10.5" width="14" height="9.5" rx="2" />
        <path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" />
    </svg>
);
export const IconRewind = (p: P) => (
    <svg {...base(p)}>
        <path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3M4.5 4.5v3.5H8" />
    </svg>
);
export const IconPencil = (p: P) => (
    <svg {...base(p)}>
        <path d="M14.5 5.5l4 4M4.5 19.5l1-4.5L15.8 4.7a1.4 1.4 0 012 0l1.5 1.5a1.4 1.4 0 010 2L9 18.5z" />
    </svg>
);
export const IconPin = (p: P) => (
    <svg {...base(p)}>
        <path d="M9 4.5h6M10 4.5v5l-3 3.5h10l-3-3.5v-5M12 13v6.5" />
    </svg>
);
export const IconTag = (p: P) => (
    <svg {...base(p)}>
        <path d="M4.5 5.5v5.2a1 1 0 00.3.7l8 8a1 1 0 001.4 0l5.3-5.3a1 1 0 000-1.4l-8-8a1 1 0 00-.7-.3H5.5a1 1 0 00-1 1z" />
        <circle cx="8.5" cy="8.5" r="1" />
    </svg>
);
export const IconLink = (p: P) => (
    <svg {...base(p)}>
        <path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1" />
    </svg>
);
export const IconCopy = (p: P) => (
    <svg {...base(p)}>
        <rect x="9" y="9" width="11" height="11" rx="2.5" />
        <path d="M5.5 15H5a1.5 1.5 0 0 1-1.5-1.5V5A1.5 1.5 0 0 1 5 3.5h8.5A1.5 1.5 0 0 1 15 5v.5" />
    </svg>
);
export const IconCheck = (p: P) => (
    <svg {...base(p)}>
        <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
);
export const IconCheckAll = (p: P) => (
    <svg {...base(p)}>
        <path d="M2.5 12.5l4.5 4.5L16.5 7.5" />
        <path d="M11.5 16l1 1L22 7.5" />
    </svg>
);
export const IconMachinePlus = (p: P) => (
    <svg {...base(p)}>
        <path d="M13.5 16H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h16a1 1 0 0 1 1 1v7.5" />
        <path d="M7 20h5M9 16v4M16 19h6M19 16v6" />
    </svg>
);
export const IconRotate = (p: P) => (
    <svg {...base(p)}>
        <path d="M19.5 12a7.5 7.5 0 11-2.2-5.3M19.5 4v4.5H15" />
    </svg>
);
export const IconExport = (p: P) => (
    <svg {...base(p)}>
        <path d="M12 15V4M7.5 8.5L12 4l4.5 4.5M5 14v4.5A1.5 1.5 0 006.5 20h11a1.5 1.5 0 001.5-1.5V14" />
    </svg>
);
export const IconImport = (p: P) => (
    <svg {...base(p)}>
        <path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 14v4.5A1.5 1.5 0 006.5 20h11a1.5 1.5 0 001.5-1.5V14" />
    </svg>
);

export const IconMic = (p: P) => (
    <svg {...base(p)}>
        <rect x="9" y="3" width="6" height="12" rx="3" />
        <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3m-3 0h6" />
    </svg>
);

export const IconCamera = (p: P) => (
    <svg {...base(p)}>
        <path d="M3 6h4l2-3h6l2 3h4a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1Z" />
        <circle cx="12" cy="13" r="4" />
    </svg>
);
