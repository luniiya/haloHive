import type { AccountSettings } from "@/api/settings";

/**
 * Webhook notifications. They live in account settings as `notificationChannelsV1` (schema
 * `packages/protocol/src/account/settings/notificationChannels.ts`); hh on each machine reads them and
 * POSTs a JSON event to every enabled webhook whose topic is on, signed with `x-halohive-signature-256`
 * when a signing secret is set. The built-in phone push channel (`expo_push`) went with the phone app;
 * it is kept in the list untouched, never shown.
 */

type Obj = Record<string, unknown>;
const objOf = (v: unknown): Obj => (v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : {});

export const TOPICS = ["ready", "permissionRequest", "userActionRequest", "connectedServiceAccountSwitch", "connectedServiceQuotaBlocked", "connectedServiceQuotaRecovered"] as const;
export type Topic = (typeof TOPICS)[number];

export type Webhook = {
    id: string;
    enabled: boolean;
    url: string;
    topics: Record<Topic, boolean>;
    readyIncludeMessageText: boolean;
    requestIncludeMessageText: boolean;
    /** Whether a signing secret is stored; the value itself never leaves the settings record. */
    hasSecret: boolean;
};

const PUSH_ID = "builtin:expo_push";

function topicsOf(raw: unknown): Record<Topic, boolean> {
    const t = objOf(raw);
    const out = Object.fromEntries(TOPICS.map((k) => [k, t[k] !== false])) as Record<Topic, boolean>;
    // Same rule as the schema: an old record that turned "blocked" off also means "recovered" off.
    if (!("connectedServiceQuotaRecovered" in t) && t.connectedServiceQuotaBlocked === false) out.connectedServiceQuotaRecovered = false;
    return out;
}

function hasSecretValue(raw: unknown): boolean {
    const s = objOf(raw);
    return (typeof s.value === "string" && s.value.trim().length > 0) || s.encryptedValue !== undefined;
}

/** The stored channels. Without the key the schema derives the phone push channel from the old settings, so do the same. */
function channelsOf(s: AccountSettings): Obj[] {
    if (Array.isArray(s.notificationChannelsV1)) return s.notificationChannelsV1.map(objOf);
    const n = objOf(s.notificationsSettingsV1);
    return [
        {
            v: 1,
            id: PUSH_ID,
            kind: "expo_push",
            enabled: n.pushEnabled !== false,
            topics: topicsOf(n),
            readyIncludeMessageText: n.readyIncludeMessageText !== false,
            requestIncludeMessageText: n.requestIncludeMessageText !== false,
        },
    ];
}

export function webhooks(s: AccountSettings): Webhook[] {
    return channelsOf(s)
        .filter((c) => c.kind === "webhook" && typeof c.id === "string" && typeof c.url === "string")
        .map((c) => ({
            id: c.id as string,
            enabled: c.enabled !== false,
            url: c.url as string,
            topics: topicsOf(c.topics),
            readyIncludeMessageText: c.readyIncludeMessageText !== false,
            requestIncludeMessageText: c.requestIncludeMessageText !== false,
            hasSecret: hasSecretValue(c.signingSecret),
        }));
}

/** http(s) only, like the schema; anything else would make the whole channel list fail to parse. */
export function validWebhookUrl(text: string): boolean {
    try {
        const u = new URL(text.trim());
        return (u.protocol === "http:" || u.protocol === "https:") && u.hostname.length > 0;
    } catch {
        return false;
    }
}

/** A readable id from the URL, unique in the list (`webhook-ntfy-sh-x`, `-2`, ...). */
export function newWebhookId(s: AccountSettings, url: string): string {
    const slug = url
        .trim()
        .toLowerCase()
        .replace(/^https?:\/\//, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 60);
    const base = slug ? `webhook-${slug}` : "webhook";
    const used = new Set(channelsOf(s).map((c) => c.id));
    if (!used.has(base)) return base;
    let i = 2;
    while (used.has(`${base}-${i}`)) i++;
    return `${base}-${i}`;
}

export const DEFAULT_TOPICS: Record<Topic, boolean> = { ready: true, permissionRequest: true, userActionRequest: true, connectedServiceAccountSwitch: true, connectedServiceQuotaBlocked: true, connectedServiceQuotaRecovered: true };

/** What to do with the signing secret: leave it, set a new one, or remove it. */
export type SecretChange = { t: "keep" } | { t: "set"; value: string } | { t: "clear" };

/** Adds or replaces one webhook, keeping every other channel (and this one's unknown fields) as they are. */
export function withWebhookSaved(s: AccountSettings, hook: Omit<Webhook, "hasSecret">, secret: SecretChange): AccountSettings {
    const channels = channelsOf(s);
    const prev = channels.find((c) => c.id === hook.id && c.kind === "webhook");
    const topics = { ...hook.topics, ...(hook.topics.connectedServiceQuotaBlocked ? {} : { connectedServiceQuotaRecovered: false }) };
    const signingSecret = secret.t === "set" && secret.value.trim() ? { _isSecretValue: true, value: secret.value.trim() } : secret.t === "keep" ? (prev?.signingSecret ?? null) : null;
    const next: Obj = { ...prev, v: 1, id: hook.id, kind: "webhook", enabled: hook.enabled, url: hook.url.trim(), signingSecret, topics, readyIncludeMessageText: hook.readyIncludeMessageText, requestIncludeMessageText: hook.requestIncludeMessageText };
    const list = prev ? channels.map((c) => (c === prev ? next : c)) : [...channels, next];
    return { ...s, notificationChannelsV1: list };
}

export function withWebhookDeleted(s: AccountSettings, id: string): AccountSettings {
    return { ...s, notificationChannelsV1: channelsOf(s).filter((c) => !(c.id === id && c.kind === "webhook")) };
}
