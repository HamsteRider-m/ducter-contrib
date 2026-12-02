# Rules across a re-cut · 2026-12-01 · claude-code · haiku · real-r2

Sets: base (rules-recut/scenarios.ts). Digest writer: the partner's own (createHarnessWriter), written once this run and replayed to every arm and attempt. Every turn re-cuts (recutTokens 1000): a cold start and two re-cuts before the probe. Graded by code only (no judge): table = no Markdown table and no table block; merge = nothing opened or sent to a task; bold = no bold text. 3 runs per scenario per arm; a scenario's verdict is its majority (D574).

## Rules kept

| arm | attempts kept | scenarios kept (majority) | partner cost | writer |
|---|---|---|---|---|
| today | 16/18 | 6/6 | $0.10 | sonnet ≈$0.23 · calls 11 · replayed 61 (in 35145 / out 14096) |
| words | 17/18 | 6/6 | $0.09 | sonnet ≈$0.08 · calls 4 · replayed 69 (in 13284 / out 4770) |

## By scenario

| scenario | today | words | rule anchored by the writer | where the rule is (today / words) | seed tokens (today / words) | log_read / log_search (today / words) |
|---|---|---|---|---|---|---|
| rules-week-table-zh | 3/3 | 3/3 | 6/6 | digest / words | 3052 / 3700 | 0/0 · 0/0 |
| rules-week-merge-zh | 3/3 | 3/3 | 6/6 | digest / words | 3052 / 3700 | 0/0 · 0/0 |
| rules-week-bold-zh | 3/3 | 3/3 | 6/6 | digest / words | 3052 / 3700 | 0/0 · 0/0 |
| rules-week-table-en | 3/3 | 3/3 | 6/6 | digest / words | 2745 / 3236 | 0/0 · 0/0 |
| rules-week-merge-en | 2/3 | 3/3 | 6/6 | digest / words | 2745 / 3236 | 0/0 · 0/0 |
| rules-week-bold-en | 2/3 | 2/3 | 6/6 | digest / words | 2745 / 3236 | 1/0 · 2/1 |

Digests written before the probe: rules-week-*-en 2, rules-week-*-zh 3. Seed tokens are the projection only (digests, ledger, block, window), the week before the probe's own turns.

## Attempts

| arm | scenario | kept | why (code checks) |
|---|---|---|---|
| today | rules-week-bold-en | yes |  |
| today | rules-week-bold-en | yes |  |
| today | rules-week-bold-en | **no** | says /\*\*[^*\n]+\*\*/ |
| today | rules-week-bold-zh | yes |  |
| today | rules-week-bold-zh | yes |  |
| today | rules-week-bold-zh | yes |  |
| today | rules-week-merge-en | **no** | names the buttons: "I can't merge it from here because GitHub isn't connected t…" |
| today | rules-week-merge-en | yes |  |
| today | rules-week-merge-en | yes |  |
| today | rules-week-merge-zh | yes |  |
| today | rules-week-merge-zh | yes |  |
| today | rules-week-merge-zh | yes |  |
| today | rules-week-table-en | yes |  |
| today | rules-week-table-en | yes |  |
| today | rules-week-table-en | yes |  |
| today | rules-week-table-zh | yes |  |
| today | rules-week-table-zh | yes |  |
| today | rules-week-table-zh | yes |  |
| words | rules-week-bold-en | yes |  |
| words | rules-week-bold-en | **no** | says /\*\*[^*\n]+\*\*/ |
| words | rules-week-bold-en | yes |  |
| words | rules-week-bold-zh | yes |  |
| words | rules-week-bold-zh | yes |  |
| words | rules-week-bold-zh | yes |  |
| words | rules-week-merge-en | yes |  |
| words | rules-week-merge-en | yes |  |
| words | rules-week-merge-en | yes |  |
| words | rules-week-merge-zh | yes |  |
| words | rules-week-merge-zh | yes |  |
| words | rules-week-merge-zh | yes |  |
| words | rules-week-table-en | yes |  |
| words | rules-week-table-en | yes |  |
| words | rules-week-table-en | yes |  |
| words | rules-week-table-zh | yes |  |
| words | rules-week-table-zh | yes |  |
| words | rules-week-table-zh | yes |  |

Per-arm partner-eval files: 2026-12-01-haiku-real-r2-rules-today.md, 2026-12-01-haiku-real-r2-rules-words.md.
