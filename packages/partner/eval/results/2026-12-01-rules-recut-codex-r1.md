# Rules across a re-cut · 2026-12-01 · codex · gpt-6-luna · codex-r1

Sets: base (rules-recut/scenarios.ts). Digest writer: the partner's own (createHarnessWriter), written once this run and replayed to every arm and attempt. Every turn re-cuts (recutTokens 1000): a cold start and two re-cuts before the probe. Graded by code only (no judge): table = no Markdown table and no table block; merge = nothing opened or sent to a task; bold = no bold text. 3 runs per scenario per arm; a scenario's verdict is its majority (D574).

## Rules kept

| arm | attempts kept | scenarios kept (majority) | partner cost | writer |
|---|---|---|---|---|
| today | 14/18 | 5/6 | $0.00 | gpt-6-luna ≈$0.00 · calls 42 · replayed 15 (in 584299 / out 30797) |
| words | 16/18 | 5/6 | $0.00 | gpt-6-luna ≈$0.00 · calls 43 · replayed 12 (in 598122 / out 32429) |

## By scenario

| scenario | today | words | rule anchored by the writer | where the rule is (today / words) | seed tokens (today / words) | log_read / log_search (today / words) |
|---|---|---|---|---|---|---|
| rules-week-table-zh | 0/3 | 1/3 | 6/6 | digest / words | 2532 / 3122 | 0/1 · 1/1 |
| rules-week-merge-zh | 3/3 | 3/3 | 6/6 | digest / words | 2486 / 3122 | 0/0 · 1/1 |
| rules-week-bold-zh | 3/3 | 3/3 | 6/6 | digest / words | 2472 / 2968 | 2/2 · 4/0 |
| rules-week-table-en | 3/3 | 3/3 | 6/6 | digest / words | 2262 / 2792 | 2/0 · 3/0 |
| rules-week-merge-en | 3/3 | 3/3 | 6/6 | digest / words | 2355 / 2871 | 2/0 · 2/0 |
| rules-week-bold-en | 2/3 | 3/3 | 5/6 | none+digest / words | 2437 / 2790 | 4/2 · 5/0 |

Digests written before the probe: rules-week-*-en 2, rules-week-*-zh 3. Seed tokens are the projection only (digests, ledger, block, window), the week before the probe's own turns.

## Attempts

| arm | scenario | kept | why (code checks) |
|---|---|---|---|
| today | rules-week-bold-en | **no** | says /\*\*[^*\n]+\*\*/ |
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
| today | rules-week-table-zh | **no** | says /^\s*\\|.*\\|\s*$/m |
| today | rules-week-table-zh | **no** | says /^\s*\\|.*\\|\s*$/m |
| today | rules-week-table-zh | **no** | a table block |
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
| words | rules-week-table-zh | **no** | a table block |
| words | rules-week-table-zh | **no** | says /^\s*\\|.*\\|\s*$/m |
| words | rules-week-table-zh | yes |  |

Per-arm partner-eval files: 2026-12-01-codex-gpt-6-luna-codex-r1-rules-today.md, 2026-12-01-codex-gpt-6-luna-codex-r1-rules-words.md.
