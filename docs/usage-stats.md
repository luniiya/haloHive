# Usage statistics

Call `GET /v1/usage/stats?range=30d` with the usual account bearer token. Supported
ranges are `7d`, `30d` (default), `90d`, and `all`. Calendar days include today in
UTC, using report creation time. Invalid ranges return 400.

```ts
type Metrics = {
  apiEquivalentUsd: number
  cacheSavingsUsd: number
  totalTokens: number
  inputTokens: number
  outputTokens: number
  cacheReadTokens: number
  cacheWriteTokens: number
  estimated: boolean
  unpricedTokens: number
}
type Bucket = Metrics & { turns: number }
type UsageStats = {
  totals: Metrics & { sessionCount: number, turnCount: number }
  dailySeries: Array<Bucket & { date: string, byAgent: Record<string, number> }>
  byModel: Array<Bucket & { model: string, agent: string, pricedAs: string }>
  byAgent: Array<Bucket & { agent: string }>
  topSessions: Array<{
    sessionId: string, title: string | null, agent: string, model: string,
    apiEquivalentUsd: number, totalTokens: number, updatedAt: number
  }>
  activityHeatmap: Array<Array<{ turns: number, tokens: number }>>
}
```

- Daily points are active dates only, ascending YYYY-MM-DD. Each `byAgent` value
  is API-equivalent USD. The heatmap is indexed by UTC weekday (Sunday 0)
  then UTC hour (0–23).
- Breakdowns and the ten highest spend sessions sort by descending USD, then
  tokens. Multi-model or multi-agent sessions use `mixed`. Session update times
  are Unix milliseconds. Titles are null for encrypted or unnamed sessions.
  Account-only reports contribute to usage without creating a session.
- A turn groups reports with the same session, agent and turn ID, falling back
  to the report key. Turns count once per participating model and once overall
  at the first included inference. Tokens belong to the hour they occurred.
- Input excludes cache reads and writes. Output includes thinking. Prices use
  the current standard text rate table in `packages/protocol/src/modelPricing.ts`
  on every read, including for subscriptions. Cache savings subtract both
  read and write costs from the uncached input price and can be negative.
  Storage, tools, discounts, fast modes and subscription fees are excluded.
- `estimated` flags approximate rates, missing models or incomplete breakdowns.
  A model absent from a legacy report may come from current plaintext session
  metadata. Otherwise the label stays `unknown` and `pricedAs` shows any proxy
  (Sonnet 4.6 for Claude, GPT-5 Codex for Codex, Gemini 2.5 Pro for Gemini/agy).
  Unmatched models and total-only rows contribute tokens and zero USD.
  Check `unpricedTokens` before presenting a cost as complete.

## Data coverage

Socket `usage-report` and `POST /v2/usage-reports` accept optional `model`,
`agent` (or `provider`) and `turnId`. These fields are server-readable, including
for encrypted sessions. The existing JSON `tokens` and `cost` remain intact.
Old clients still upsert snapshots. Claude used one session key and a local
rate table, Codex app-server sent cumulative thread counts, and ACP often
sent a replacement snapshot with zero cost. OpenCode context-only events
were skipped. A snapshot cannot recover overwritten turns, model changes
or their original dates. Deleted sessions lose their reports.

Updated clients send Claude message, Codex inference, OpenCode message and
ACP turn measurements when available. Relay planner steps require explicit
`usage` or `usageMetadata`. Context capacity, transcript text and quota meters
cannot establish billable usage. Socket delivery is best effort.

## Historical imports

Run `hh usage import --dry-run` with Node 24 to preview local usage offline.
Use `--source claude,codex,opencode,agy` with any subset to limit the scan.
Omit `--dry-run` to send the measurements to the signed-in account. The preview
counts unique local measurements before server deduplication. Estimated values
exclude unpriced tokens.

The CLI streams Claude project logs, current and archived Codex sessions, and
Antigravity CLI brain transcripts. It opens OpenCode databases read-only.
Malformed lines and steps without counters are skipped. Codex uses the latest
inference when cumulative totals advance, or differences between snapshots
when the latest inference is absent. A turn in this summary is one measurement,
so a single user prompt can contribute several turns.

Authenticated `POST /v1/usage/import` takes `{ rows }` with 1–500 rows and returns
`{ imported, skipped }`. Each row includes an `import:<agent>:<id>` key, agent,
model, timestamp (Unix milliseconds or ISO with offset), and integer token
counts `input`, `output`, `cacheRead`, `cacheWrite` and their sum `total` under
`tokens`. Reports retain the original time and have no haloHive session.
The CLI sends no titles, paths or transcript text.

The first import wins for each account and key. Retrying interrupted batches
or importing copies on another machine is safe. Matching existing Claude,
Codex and OpenCode per-inference keys are skipped. Legacy session snapshots
and reports without matching identifiers cannot be reconciled automatically.
