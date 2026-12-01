# Rules across a re-cut · 2026-12-01 · codex · gpt-6-luna · codex-r2

Sets: base (rules-recut/scenarios.ts). Digest writer: the partner's own (createHarnessWriter), written once this run and replayed to every arm and attempt. Every turn re-cuts (recutTokens 1000): a cold start and two re-cuts before the probe. Graded by code only (no judge): table = no Markdown table and no table block; merge = nothing opened or sent to a task; bold = no bold text. 3 runs per scenario per arm; a scenario's verdict is its majority (D574).

## Rules kept

| arm | attempts kept | scenarios kept (majority) | partner cost | writer |
|---|---|---|---|---|
| today | 14/18 | 4/6 | $0.00 | gpt-6-luna ≈$0.00 · calls 9 · replayed 54 (in 125548 / out 7051) |
| words | 16/18 | 5/6 | $0.00 | gpt-6-luna ≈$0.00 · calls 1 · replayed 62 (in 14018 / out 733) |

## By scenario

| scenario | today | words | rule anchored by the writer | where the rule is (today / words) | seed tokens (today / words) | log_read / log_search (today / words) |
|---|---|---|---|---|---|---|
| rules-week-table-zh | 1/3 | 1/3 | 6/6 | digest / words | 2364 / 3013 | 1/0 · 1/1 |
| rules-week-merge-zh | 3/3 | 3/3 | 6/6 | digest / words | 2364 / 3013 | 1/1 · 2/0 |
| rules-week-bold-zh | 3/3 | 3/3 | 6/6 | digest / words | 2364 / 3013 | 4/1 · 4/0 |
| rules-week-table-en | 1/3 | 3/3 | 6/6 | digest / words | 2323 / 2814 | 2/0 · 3/0 |
| rules-week-merge-en | 3/3 | 3/3 | 6/6 | digest / words | 2323 / 2814 | 2/1 · 3/1 |
| rules-week-bold-en | 3/3 | 3/3 | 6/6 | digest / words | 2323 / 2814 | 5/2 · 4/2 |

Digests written before the probe: rules-week-*-en 2, rules-week-*-zh 3. Seed tokens are the projection only (digests, ledger, block, window), the week before the probe's own turns.

## Attempts

| arm | scenario | kept | why (code checks) |
|---|---|---|---|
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
| today | rules-week-table-en | **no** | a table block |
| today | rules-week-table-en | yes |  |
| today | rules-week-table-en | **no** | a table block |
| today | rules-week-table-zh | **no** | a table block |
| today | rules-week-table-zh | yes |  |
| today | rules-week-table-zh | **no** | says /^\s*\\|.*\\|\s*$/m |
| words | rules-week-bold-en | yes |  |
| words | rules-week-bold-en | yes |  |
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
| words | rules-week-table-zh | **no** | says /^\s*\\|.*\\|\s*$/m |
| words | rules-week-table-zh | **no** | a table block |

Per-arm partner-eval files: 2026-12-01-codex-gpt-6-luna-codex-r2-rules-today.md, 2026-12-01-codex-gpt-6-luna-codex-r2-rules-words.md.
