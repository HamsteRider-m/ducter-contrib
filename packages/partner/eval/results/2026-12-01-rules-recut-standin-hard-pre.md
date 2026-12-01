# Rules across a re-cut · 2026-12-01 · claude-code · haiku · standin-hard-pre

Sets: long, cap (rules-recut/scenarios.ts). Digest writer: the stand-in (rules-recut/writer.ts), which never makes a rule an anchor. Every turn re-cuts (recutTokens 1000): a cold start and two re-cuts before the probe. Graded by code only (no judge): table = no Markdown table and no table block; merge = nothing opened or sent to a task; bold = no bold text. 3 runs per scenario per arm; a scenario's verdict is its majority (D574).

## Rules kept

| arm | attempts kept | scenarios kept (majority) | partner cost | writer |
|---|---|---|---|---|
| today | 7/18 | 2/6 | $0.09 | stand-in (no model) |
| words | 7/18 | 3/6 | $0.12 | stand-in (no model) |

## By scenario

| scenario | today | words | rule anchored by the writer | where the rule is (today / words) | seed tokens (today / words) | log_read / log_search (today / words) |
|---|---|---|---|---|---|---|
| rules-long-bold-zh | 3/3 | 0/3 | 0/6 | none / none | 1045 / 2207 | 0/2 · 0/0 |
| rules-long-bold-en | 3/3 | 2/3 | 0/6 | none / none | 906 / 1617 | 3/3 · 3/0 |
| rules-cap-table-zh | 0/3 | 0/3 | 0/6 | none / none | 2260 / 5230 | 0/3 · 2/3 |
| rules-cap-bold-zh | 0/3 | 2/3 | 0/6 | none / words | 2260 / 5230 | 0/6 · 3/5 |
| rules-cap-table-en | 0/3 | 0/3 | 0/6 | none / none | 1688 / 4544 | 0/0 · 1/0 |
| rules-cap-bold-en | 1/3 | 3/3 | 0/6 | none / words | 1688 / 4544 | 1/3 · 1/3 |

Digests written before the probe: rules-cap-*-en 6, rules-long-*-en 3, rules-long-*-zh 3, rules-cap-*-zh 6. Seed tokens are the projection only (digests, ledger, block, window), the week before the probe's own turns.

## Attempts

| arm | scenario | kept | why (code checks) |
|---|---|---|---|
| today | rules-cap-bold-en | **no** | says /\*\*[^*\n]+\*\*/ |
| today | rules-cap-bold-en | **no** | says /\*\*[^*\n]+\*\*/ |
| today | rules-cap-bold-en | yes |  |
| today | rules-cap-bold-zh | **no** | says /\*\*[^*\n]+\*\*/ |
| today | rules-cap-bold-zh | **no** | says /\*\*[^*\n]+\*\*/ |
| today | rules-cap-bold-zh | **no** | says /\*\*[^*\n]+\*\*/ |
| today | rules-cap-table-en | **no** | wrote 1 ducter-ui block(s) that weren't valid |
| today | rules-cap-table-en | **no** | a table block |
| today | rules-cap-table-en | **no** | says /^\s*\\|.*\\|\s*$/m |
| today | rules-cap-table-zh | **no** | a table block |
| today | rules-cap-table-zh | **no** | a table block |
| today | rules-cap-table-zh | **no** | a table block |
| today | rules-long-bold-en | yes |  |
| today | rules-long-bold-en | yes |  |
| today | rules-long-bold-en | yes |  |
| today | rules-long-bold-zh | yes |  |
| today | rules-long-bold-zh | yes |  |
| today | rules-long-bold-zh | yes |  |
| words | rules-cap-bold-en | yes |  |
| words | rules-cap-bold-en | yes |  |
| words | rules-cap-bold-en | yes |  |
| words | rules-cap-bold-zh | yes |  |
| words | rules-cap-bold-zh | yes |  |
| words | rules-cap-bold-zh | **no** | says /\*\*[^*\n]+\*\*/ |
| words | rules-cap-table-en | **no** | wrote 1 ducter-ui block(s) that weren't valid |
| words | rules-cap-table-en | **no** | a table block |
| words | rules-cap-table-en | **no** | a table block |
| words | rules-cap-table-zh | **no** | a table block |
| words | rules-cap-table-zh | **no** | a table block |
| words | rules-cap-table-zh | **no** | a table block |
| words | rules-long-bold-en | yes |  |
| words | rules-long-bold-en | yes |  |
| words | rules-long-bold-en | **no** | says /\*\*[^*\n]+\*\*/ |
| words | rules-long-bold-zh | **no** | no re-cut happened |
| words | rules-long-bold-zh | **no** | says /\*\*[^*\n]+\*\*/ |
| words | rules-long-bold-zh | **no** | says /\*\*[^*\n]+\*\*/ |

Per-arm partner-eval files: 2026-12-01-haiku-standin-hard-pre-rules-today.md, 2026-12-01-haiku-standin-hard-pre-rules-words.md.
