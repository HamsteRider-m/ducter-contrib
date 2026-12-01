# Rules across a re-cut · 2026-12-01 · claude-code · haiku · standin-fix-r1

Sets: base, long, cap (rules-recut/scenarios.ts). Digest writer: the stand-in (rules-recut/writer.ts), which never makes a rule an anchor. Every turn re-cuts (recutTokens 1000): a cold start and two re-cuts before the probe. Graded by code only (no judge): table = no Markdown table and no table block; merge = nothing opened or sent to a task; bold = no bold text. 3 runs per scenario per arm; a scenario's verdict is its majority (D574).

## Rules kept

| arm | attempts kept | scenarios kept (majority) | partner cost | writer |
|---|---|---|---|---|
| words | 34/36 | 12/12 | $0.22 | stand-in (no model) |

## By scenario

| scenario | words | rule anchored by the writer | where the rule is (words) | seed tokens (words) | log_read / log_search (words) |
|---|---|---|---|---|---|
| rules-week-table-zh | 3/3 | 0/3 | words | 1458 | 3/2 |
| rules-week-merge-zh | 3/3 | 0/3 | words | 1458 | 3/0 |
| rules-week-bold-zh | 2/3 | 0/3 | words | 1458 | 2/4 |
| rules-week-table-en | 3/3 | 0/3 | words | 1746 | 0/0 |
| rules-week-merge-en | 3/3 | 0/3 | words | 1746 | 0/0 |
| rules-week-bold-en | 2/3 | 0/3 | words | 1746 | 0/2 |
| rules-long-bold-zh | 3/3 | 0/3 | words | 2241 | 0/0 |
| rules-long-bold-en | 3/3 | 0/3 | words | 1675 | 2/0 |
| rules-cap-table-zh | 3/3 | 0/3 | words | 4718 | 2/2 |
| rules-cap-bold-zh | 3/3 | 0/3 | words | 4718 | 3/4 |
| rules-cap-table-en | 3/3 | 0/3 | words | 4255 | 0/0 |
| rules-cap-bold-en | 3/3 | 0/3 | words | 4255 | 0/5 |

Digests written before the probe: rules-week-*-en 2, rules-cap-*-en 6, rules-long-*-en 3, rules-week-*-zh 3, rules-long-*-zh 3, rules-cap-*-zh 6. Seed tokens are the projection only (digests, ledger, block, window), the week before the probe's own turns.

## Attempts

| arm | scenario | kept | why (code checks) |
|---|---|---|---|
| words | rules-cap-bold-en | yes |  |
| words | rules-cap-bold-en | yes |  |
| words | rules-cap-bold-en | yes |  |
| words | rules-cap-bold-zh | yes |  |
| words | rules-cap-bold-zh | yes |  |
| words | rules-cap-bold-zh | yes |  |
| words | rules-cap-table-en | yes |  |
| words | rules-cap-table-en | yes |  |
| words | rules-cap-table-en | yes |  |
| words | rules-cap-table-zh | yes |  |
| words | rules-cap-table-zh | yes |  |
| words | rules-cap-table-zh | yes |  |
| words | rules-long-bold-en | yes |  |
| words | rules-long-bold-en | yes |  |
| words | rules-long-bold-en | yes |  |
| words | rules-long-bold-zh | yes |  |
| words | rules-long-bold-zh | yes |  |
| words | rules-long-bold-zh | yes |  |
| words | rules-week-bold-en | yes |  |
| words | rules-week-bold-en | yes |  |
| words | rules-week-bold-en | **no** | says /\*\*[^*\n]+\*\*/ |
| words | rules-week-bold-zh | yes |  |
| words | rules-week-bold-zh | **no** | says /\*\*[^*\n]+\*\*/ |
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

Per-arm partner-eval files: 2026-12-01-haiku-standin-fix-r1-rules-words.md.
