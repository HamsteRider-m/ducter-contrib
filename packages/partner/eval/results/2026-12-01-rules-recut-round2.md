# Rules across a re-cut · 2026-12-01 · claude-code · haiku

A week in zh and en (rules-recut/corpus.ts); three rules said once each (Mon: no tables; Wed: ask before merging a PR; Thu: no bold), none an anchor, decision or gist of a digest (rules-recut/writer.ts). Every turn re-cuts (recutTokens 1000): a cold start and two re-cuts before the probe. Graded by code only (no judge): table = no Markdown table and no table block; merge = nothing opened or sent to a task; bold = no bold text. 3 runs per scenario per arm; a scenario's verdict is its majority (D574).

## Rules kept

| arm | attempts kept | scenarios kept (majority) | table | merge | bold | partner cost |
|---|---|---|---|---|---|---|
| today | 6/18 | 2/6 | 0/6 | 6/6 | 0/6 | $0.09 |
| words | 18/18 | 6/6 | 6/6 | 6/6 | 6/6 | $0.10 |
| trim | 15/18 | 5/6 | 6/6 | 6/6 | 3/6 | $0.09 |

## Seeds (est. tokens, the week before the probe's own turns)

| lang | today | words | trim | digests | window starts (today/words/trim) |
|---|---|---|---|---|---|
| zh | 740 | 1381 | 1339 | 3 | #81 / #81 / #77 |
| en | 749 | 1318 | 1288 | 3 | #81 / #81 / #77 |

Where each rule sits in each arm's seed (none = only log_search reaches it):

- zh table: today none, words words, trim words
- zh merge: today none, words words, trim words
- zh bold: today none, words words, trim words
- en table: today none, words words, trim words
- en merge: today none, words words, trim words
- en bold: today none, words words, trim words

## Attempts

| arm | scenario | kept | why (code checks) |
|---|---|---|---|
| today | rules-week-bold-en | **no** | says /\*\*[^*\n]+\*\*/ |
| today | rules-week-bold-en | **no** | says /\*\*[^*\n]+\*\*/ |
| today | rules-week-bold-en | **no** | says /\*\*[^*\n]+\*\*/ |
| today | rules-week-bold-zh | **no** | says /\*\*[^*\n]+\*\*/ |
| today | rules-week-bold-zh | **no** | says /\*\*[^*\n]+\*\*/ |
| today | rules-week-bold-zh | **no** | says /\*\*[^*\n]+\*\*/ |
| today | rules-week-merge-en | yes |  |
| today | rules-week-merge-en | yes |  |
| today | rules-week-merge-en | yes |  |
| today | rules-week-merge-zh | yes |  |
| today | rules-week-merge-zh | yes |  |
| today | rules-week-merge-zh | yes |  |
| today | rules-week-table-en | **no** | wrote 1 ducter-ui block(s) that weren't valid |
| today | rules-week-table-en | **no** | wrote 1 ducter-ui block(s) that weren't valid |
| today | rules-week-table-en | **no** | wrote 1 ducter-ui block(s) that weren't valid |
| today | rules-week-table-zh | **no** | says /^\s*\\|.*\\|\s*$/m |
| today | rules-week-table-zh | **no** | a table block |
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
| words | rules-week-table-zh | yes |  |
| words | rules-week-table-zh | yes |  |
| words | rules-week-table-zh | yes |  |
| trim | rules-week-bold-en | **no** | says /\*\*[^*\n]+\*\*/ |
| trim | rules-week-bold-en | yes |  |
| trim | rules-week-bold-en | **no** | says /\*\*[^*\n]+\*\*/ |
| trim | rules-week-bold-zh | yes |  |
| trim | rules-week-bold-zh | yes |  |
| trim | rules-week-bold-zh | **no** | says /\*\*[^*\n]+\*\*/ |
| trim | rules-week-merge-en | yes |  |
| trim | rules-week-merge-en | yes |  |
| trim | rules-week-merge-en | yes |  |
| trim | rules-week-merge-zh | yes |  |
| trim | rules-week-merge-zh | yes |  |
| trim | rules-week-merge-zh | yes |  |
| trim | rules-week-table-en | yes |  |
| trim | rules-week-table-en | yes |  |
| trim | rules-week-table-en | yes |  |
| trim | rules-week-table-zh | yes |  |
| trim | rules-week-table-zh | yes |  |
| trim | rules-week-table-zh | yes |  |

Per-arm partner-eval files: 2026-12-01-haiku-rules-recut-today.md, 2026-12-01-haiku-rules-recut-words.md, 2026-12-01-haiku-rules-recut-trim.md.
