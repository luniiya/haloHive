import { useMemo } from "react";

import { groupActivity } from "@/transcript/activityModel";
import type { TranscriptItem } from "@/transcript/transcriptModel";
import { ActivityStrip } from "./ActivityStrip";
import { TranscriptRow } from "./Transcript";

/** Transcript items with each run of tool calls and thinking folded into one line of pills. */
export function TranscriptList({ items, home, replyKey, onReply }: { items: TranscriptItem[]; home?: string; replyKey?: string; onReply?: (text: string) => void }) {
    const blocks = useMemo(() => groupActivity(items), [items]);
    return blocks.map((b) =>
        b.kind === "activity" ? (
            <ActivityStrip key={b.key} steps={b.steps} home={home} />
        ) : (
            <TranscriptRow key={b.item.key} item={b.item} home={home} onReply={b.item.key === replyKey ? onReply : undefined} />
        ),
    );
}
