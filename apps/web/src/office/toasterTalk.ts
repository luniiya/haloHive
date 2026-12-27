// What is said at the toaster: the agent coaxes it, the toaster (mostly) toasts. From the wall clock, so every screen
// hears the same line.

import type { MessageKey } from "@/i18n";

const ASK: MessageKey[] = ["toasterAsk1", "toasterAsk2", "toasterAsk3", "toasterAsk4"];
const REPLY: MessageKey[] = ["toasterReply1", "toasterReply2", "toasterReply1", "toasterReply3"];
/** How long one line stays up. */
export const LINE_MS = 3000;

export function toasterLine(now: number): { who: "agent" | "toaster"; text: MessageKey } {
    const n = Math.floor(now / LINE_MS);
    const exchange = Math.floor(n / 2) % ASK.length;
    return n % 2 === 0 ? { who: "agent", text: ASK[exchange]! } : { who: "toaster", text: REPLY[exchange]! };
}
