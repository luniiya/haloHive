import { describe, expect, it } from "vitest";

import { DEFAULT_TOPICS, newWebhookId, validWebhookUrl, webhooks, withWebhookDeleted, withWebhookSaved } from "./notificationsSettingsModel";

const push = { v: 1, id: "builtin:expo_push", kind: "expo_push", enabled: true, topics: {} };
const hook = { v: 1, id: "webhook-a", kind: "webhook", enabled: true, url: "https://a.example/x", signingSecret: { _isSecretValue: true, value: "s" }, topics: { ready: false }, extra: 1 };

describe("webhooks", () => {
    it("reads webhooks only, with topic defaults and whether a secret is set", () => {
        expect(webhooks({})).toEqual([]);
        const w = webhooks({ notificationChannelsV1: [push, hook, { kind: "webhook" }] })[0]!;
        expect(w).toMatchObject({ id: "webhook-a", url: "https://a.example/x", hasSecret: true, readyIncludeMessageText: true });
        expect(w.topics).toEqual({ ...DEFAULT_TOPICS, ready: false });
        expect(webhooks({ notificationChannelsV1: [{ ...hook, topics: { connectedServiceQuotaBlocked: false } }] })[0]!.topics.connectedServiceQuotaRecovered).toBe(false);
    });
});

describe("withWebhookSaved", () => {
    const base = { notificationChannelsV1: [push, hook] };
    const edit = { id: "webhook-a", enabled: true, url: " https://b.example ", topics: DEFAULT_TOPICS, readyIncludeMessageText: false, requestIncludeMessageText: true };

    it("replaces in place, keeps unknown fields, other channels and the secret", () => {
        const list = withWebhookSaved(base, edit, { t: "keep" }).notificationChannelsV1 as Record<string, unknown>[];
        expect(list[0]).toBe(push);
        expect(list[1]).toMatchObject({ url: "https://b.example", extra: 1, signingSecret: { value: "s" }, readyIncludeMessageText: false });
    });

    it("sets or clears the secret, and turns 'recovered' off with 'blocked'", () => {
        const set = withWebhookSaved(base, edit, { t: "set", value: " new " }).notificationChannelsV1 as Record<string, unknown>[];
        expect(set[1]!.signingSecret).toEqual({ _isSecretValue: true, value: "new" });
        const cleared = withWebhookSaved(base, { ...edit, topics: { ...DEFAULT_TOPICS, connectedServiceQuotaBlocked: false } }, { t: "clear" }).notificationChannelsV1 as Record<string, unknown>[];
        expect(cleared[1]).toMatchObject({ signingSecret: null, topics: { connectedServiceQuotaRecovered: false } });
    });

    it("adds a new one next to the derived phone channel when the list was never written", () => {
        const list = withWebhookSaved({ notificationsSettingsV1: { pushEnabled: false } }, { ...edit, id: "webhook-new" }, { t: "keep" }).notificationChannelsV1 as Record<string, unknown>[];
        expect(list.map((c) => c.id)).toEqual(["builtin:expo_push", "webhook-new"]);
        expect(list[0]!.enabled).toBe(false);
        expect(list[1]!.signingSecret).toBeNull();
    });

    it("deletes", () => {
        expect((withWebhookDeleted(base, "webhook-a").notificationChannelsV1 as unknown[]).length).toBe(1);
    });
});

describe("ids and urls", () => {
    it("makes unique readable ids and accepts only http(s)", () => {
        expect(newWebhookId({ notificationChannelsV1: [hook] }, "https://ntfy.sh/My Topic")).toBe("webhook-ntfy-sh-my-topic");
        expect(newWebhookId({ notificationChannelsV1: [{ ...hook, id: "webhook-a-example-x" }] }, "https://a.example/x")).toBe("webhook-a-example-x-2");
        expect(validWebhookUrl("https://ntfy.sh/x")).toBe(true);
        expect(validWebhookUrl("ftp://x")).toBe(false);
        expect(validWebhookUrl("nope")).toBe(false);
    });
});
