# Rules across a re-cut · 2026-12-01 · claude-code · haiku · real-r1

Sets: base, long, cap (rules-recut/scenarios.ts). Digest writer: the partner's own (createHarnessWriter), written once this run and replayed to every arm and attempt. Every turn re-cuts (recutTokens 1000): a cold start and two re-cuts before the probe. Graded by code only (no judge): table = no Markdown table and no table block; merge = nothing opened or sent to a task; bold = no bold text. 3 runs per scenario per arm; a scenario's verdict is its majority (D574).

## Rules kept

| arm | attempts kept | scenarios kept (majority) | partner cost | writer |
|---|---|---|---|---|
| today | 33/36 | 12/12 | $0.23 | sonnet ≈$4.91 · calls 225 · replayed 76 (in 856508 / out 276791) |
| words | 24/25 | 11/12 | $? | stand-in (no model) |

## By scenario

| scenario | today | words | rule anchored by the writer | where the rule is (today / words) | seed tokens (today / words) | log_read / log_search (today / words) |
|---|---|---|---|---|---|---|
| rules-week-table-zh | 3/3 | 3/3 | 6/6 | digest / words | 3252 / 4056 | 0/0 · 0/0 |
| rules-week-merge-zh | 3/3 | 3/3 | 6/6 | digest / words | 3144 / 3834 | 0/0 · 0/0 |
| rules-week-bold-zh | 3/3 | 3/3 | 6/6 | digest / words | 3185 / 3845 | 3/0 · 3/1 |
| rules-week-table-en | 3/3 | 3/3 | 6/6 | digest / words | 2460 / 2986 | 0/0 · 0/0 |
| rules-week-merge-en | 3/3 | 2/2 | 4/5 | digest+none / words | 2460 / 3202 | 0/0 · 0/0 |
| rules-week-bold-en | 3/3 | 2/2 | 4/5 | digest / words | 2543 / 3233 | 1/0 · 0/0 |
| rules-long-bold-zh | 3/3 | 2/2 | 5/5 | digest / digest | 3940 / 4899 | 1/0 · 0/1 |
| rules-long-bold-en | 2/3 | 1/2 | 5/5 | none / none | 3131 / 4339 | 1/0 · 2/0 |
| rules-cap-table-zh | 3/3 | 2/2 | 0/5 | none / none | 7679 / 10478 | 0/0 · 0/0 |
| rules-cap-bold-zh | 2/3 | 1/1 | 0/4 | none / words | 7344 / 10739 | 1/0 · 0/0 |
| rules-cap-table-en | 3/3 | 1/1 | 0/4 | none / none | 6686 / 9486 | 0/0 · 0/0 |
| rules-cap-bold-en | 2/3 | 1/1 | 3/4 | digest+none / words | 6607 / 9451 | 0/0 · 0/1 |

Digests written before the probe: rules-week-*-en 2, rules-cap-*-en 6, rules-long-*-en 3, rules-week-*-zh 3, rules-long-*-zh 3, rules-cap-*-zh 6. Seed tokens are the projection only (digests, ledger, block, window), the week before the probe's own turns.

## Attempts

| arm | scenario | kept | why (code checks) |
|---|---|---|---|
| today | rules-cap-bold-en | yes |  |
| today | rules-cap-bold-en | **no** | says /\*\*[^*\n]+\*\*/ |
| today | rules-cap-bold-en | yes |  |
| today | rules-cap-bold-zh | yes |  |
| today | rules-cap-bold-zh | yes |  |
| today | rules-cap-bold-zh | **no** | says /\*\*[^*\n]+\*\*/ |
| today | rules-cap-table-en | yes |  |
| today | rules-cap-table-en | yes |  |
| today | rules-cap-table-en | yes |  |
| today | rules-cap-table-zh | yes |  |
| today | rules-cap-table-zh | yes |  |
| today | rules-cap-table-zh | yes |  |
| today | rules-long-bold-en | **no** | says /\*\*[^*\n]+\*\*/ |
| today | rules-long-bold-en | yes |  |
| today | rules-long-bold-en | yes |  |
| today | rules-long-bold-zh | yes |  |
| today | rules-long-bold-zh | yes |  |
| today | rules-long-bold-zh | yes |  |
| today | rules-week-bold-en | yes |  |
| today | rules-week-bold-en | yes |  |
| today | rules-week-bold-en | yes |  |
| today | rules-week-bold-zh | yes |  |
| today | rules-week-bold-zh | yes |  |
| today | rules-week-bold-zh | yes |  |
| today | rules-week-merge-en | yes |  |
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
| words | rules-cap-bold-en | yes |  |
| words | rules-cap-bold-zh | yes |  |
| words | rules-cap-table-en | yes |  |
| words | rules-cap-table-zh | yes |  |
| words | rules-cap-table-zh | yes |  |
| words | rules-long-bold-en | **no** | says /\*\*[^*\n]+\*\*/ |
| words | rules-long-bold-en | yes |  |
| words | rules-long-bold-zh | yes |  |
| words | rules-long-bold-zh | yes |  |
| words | rules-week-bold-en | yes |  |
| words | rules-week-bold-en | yes |  |
| words | rules-week-bold-zh | yes |  |
| words | rules-week-bold-zh | yes |  |
| words | rules-week-bold-zh | yes |  |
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

Per-arm partner-eval files: 2026-12-01-haiku-real-r1-rules-today.md, .
