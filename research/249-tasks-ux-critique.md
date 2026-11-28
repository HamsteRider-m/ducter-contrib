# 249: The Tasks surfaces and Plugins, critiqued (why micro-operation work feels one layer away)

Date: 2026-11-28. Method: an /impeccable critique with two isolated assessments, (A) a design-director
review of the author's four Mac screenshots (Settings › Plugins, the Tasks overview, an opened task, and the
reference agent GUI he uses daily for micro-operations) plus the design notes and web sources, and (B) the
impeccable detector over 16 TSX files and headless-Chrome evidence on demo cores. Snapshot:
`.impeccable/critique/2026-11-28T13-49-02Z__apps-web-src-onhand-tsx.md` (local, gitignored).

## Findings

Nielsen score 22/40 (1:2, 2:2, 3:3, 4:2, 5:3, 6:2, 7:1, 8:2, 9:3, 10:2). VERIFIED (screenshots, sources).

**Specificity.** What stands still is authored for Ducter (the clay figures, drawn icons, the partner's one-line
state with its pose). What moves is not: an opened task is a warm chat log; nothing is shaped like the work
(PRs, branches, checks, diffs). The reference GUI's specificity lives in the work; Ducter's in the chrome.

**Detector (B).** 16 files, 0 findings (a canary proved the scanner reads TSX). Browser: real — a skipped
heading (h1 任务 → h3) and `.import-meta` cramped under its divider; false positives — cream palette (Pebble,
D53), bounce easing (the documented `--spring` token), flat type hierarchy (a CJK app scale of 12–20 px).

**Why micro-operation work feels 隔着点啥 (ranked).**
1. The opened task's transcript is addressed to Ducter, not the person: 告诉 Ducter 做完了
   (`apps/web/src/i18n.ts` `task.report.done`), Ducter 对它说 with the English watcher text
   (`packages/core/src/owned.ts` "News on your PR … (Ducter watches it for you)"), the agent saying it will
   sync to Ducter and naming `report_to_main`. One merge (#11230) is said 4+ times in two voices.
2. Serial focus: one task at a time behind ‹3/16›; the reference shows two live sessions, each steerable.
3. Status is prose only: no result object (PR, checks, merged), so it is re-read, and repetition shows.
4. A project is a lens, not a place: no ＋ per repository; the branch, the builder's unit, is an unreadable slug.
5. Steering is out of sight: the composer shows a paperclip and 上下文 42%; no agent/model/effort, no / hint.
6. Summary layers stack: the card subtitle, the rail's 它说, the report, the agent's words, the partner's wake.

Where the partner helps: the overview (triage, 最早 21:55 回来), 看守中, plain-word reasons on stopped work.
Inside a task it should step back to one folded line per intervention.

**Plugins.** One real item wrapped in five texts; the icon is 待办来源's; 怎么装 › sends the person to a CLI doc.

## The author's rulings (2026-11-28)

1. Partner↔agent traffic in a task folds to one line in the person's language (opening to the raw text);
   a result appears once as a card (PR, checks, merged); restatements fold away; agents never name internal
   tools to the person.
2. Two to three tasks side by side, each with its own composer, as the third zoom level for several things.
3. An opened coding task's header is built around its PR: a PR chip in place of the branch slug, the main
   verb following state (建 PR / 看改动 / 合并 behind Go), 工作台 as a right-hand panel beside the conversation.
4. Plugins becomes a marketplace with Import's available list folded in: shelves per kind, art-first clay
   cards, trust marks (官方 / 你加的仓库), a what-it-reads line, live try-on for looks, a consent sheet
   它会 / 它不会.

Also P1/P2 from the critique, taken as defaults: a ＋ on every project row opening a prefilled new task;
the composer always shows agent, model and effort, a / hint and ⌘L, names the agent in its placeholder, and
warms at 70% context with 压缩; the overview uses one row grid with actions on the title's baseline within a
~760 px measure, 来自 and 概览/列表 on one row; the duplicate project row investigated; Plugins gets its own art.

## Implications for Ducter

Three build briefs, run in parallel on `cc-taskux` (main + D676): (A) the task's I/O, (B) the work-shaped
header, the composer, ＋ per project and the overview grid, (C) the marketplace. Side by side (ruling 2)
follows A and B, since it lays out what they build. Each brief records its own decision.

## Summary

The layer the author feels is literal: the task transcript is the partner's channel. Fold it, give results
an object, let several tasks stand side by side, make the PR the task's head, and put steering at the
composer; Plugins becomes a clay marketplace that Import joins.
