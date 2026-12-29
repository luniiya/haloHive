import { chatEmoji } from "@/sessions/chatModel";
import { IconChat } from "./icons";

export function ChatIcon({ icon, size }: { icon?: string; size: number }) {
    const emoji = chatEmoji(icon);
    return emoji ? <span aria-hidden style={{ fontSize: size, lineHeight: 1 }}>{emoji}</span> : <IconChat size={size} />;
}
