# 255: mostly-empty proactive days — the shadow finds nothing because the funnel died at the month budget, and the person's real work never enters the ledger

Read of the author's home (hel, read-only) and of the proactive code path
(`packages/core/src/proactive/`: `engine.ts`, `wider.ts`, `cross.ts`, `shadow-review.ts`,
`judge.ts`, plus `detect.ts`, `stage1.ts`, `triage.ts`, `watch.ts`, `ledger.ts`), on
2026-11-30. Question: every morning 2026-11-26..11-29, `shadow_finds` logged 38–50 facts and
`findings: []` (`dropped: []`, `detectorsOnly: []`), and the morning note carried only the to-do
pile or an occasional `next_step` — why is nothing ever found or offered?

People, accounts and services are described by role here, never by name: this report is about
Ducter's own behaviour.

## 1. What the Log and the state files show (VERIFIED, hel seq numbers)

- **Morning notes 11-26..11-29 carried only the pile plus one `next_step`.** `finds` events
  (partner stream): 11-26 seq 75212 = `next_step` + `todos`; 11-27 seq 84598 = `next_step` +
  `todos`; 11-28 seq 87325 = `todos` only; 11-29 seq 89543 = `todos` only. Nothing from mail or
  calendar passed in four days. (The `todos` line is D359's own offer from the task sources; the
  `next_step` are D458/wider leads from Ducter's own finished tasks.)
- **The shadow pass ran every day and the model answered `[]`.** `shadow_finds` events seq
  47538, 56316, 63918, 75219, 84600, 87330, 89545 (2026-11-23T23:02 → 11-29T23:02): `facts`
  52/51/52/50/47/42/38, `findings: []`, `repeats: 0`, `dropped: []`, `detectorsOnly: []`,
  `skipped` absent, `tokens` 13691/12900/12999/13577/12744/12356/12056, no error. The `look_used`
  events for `what: "cross"` (the cheapest model of the partner's brain) show ~12.0–12.9k input
  tokens and **5 output tokens** each day — the answer was a tiny empty array (`[]`; VERIFIED
  token count, INFERRED text). A JSON-parse failure of a real answer would have cost far more than
  5 output tokens, and `guardFindings` dropping everything would have shown `dropped` entries
  (there are none), so the model returned an empty answer, not a discarded one.
- **The monthly budget for the only watched source ran out on 2026-11-16T20:21.** An `ai_msg`
  (seq 13954) said the source's month was used up and only urgent things would be said.
  `proactive.json` today: that connection's `month.tokens = 2_002_141` with `told` set (the
  2,000,000 default, design/connectors.md §10, D114). It is the **only** watchable connection in
  `connections.json` (one mailbox, its calendar and a team chat), and every one of the 163
  ledger facts refers to it.
- **The ledger froze on 11-16 and decayed.** `findings.json`: 163 facts — `booking` 8,
  `meeting` 5, `renewal` 1, `payment` 2, `change` 1, `service` 44, and the waiting detectors'
  `ask_in` 17 (16 addressed to a person), `reply` 85 — all from that one connection (mail 138,
  calendar 10, team chat 15). No new facts were noted after the budget died; the shadow's shown
  set shrank 52 → 38 as facts expired.
- **`detectorsOnly: []` and the offers both follow from the ledger's shape — and the two candidates
  that did exist were dropped by the budget.** Running this tree's `detect()` over a read-only copy
  of `findings.json` at the pass times (VERIFIED): 2026-11-26T23:03 → 2 candidates, both
  `waiting_on_you` cost 90, not urgent, 1 fact each (two people asking again about an open bug);
  11-27T23:03 → the same 2; 2026-11-29T23:03 → **0 candidates** (every ask crossed D403's
  10-working-day stale line and the frozen ledger held nothing else ripe). The 11-26/27 pair never
  reached the note or the judge: with the source over budget, `judged()`'s
  `sourcesOver(c) && !c.urgent` drops exactly them (`proactive-cost.test.ts` pins this filter). A
  detector "join" (2+ facts or a mismatch) never existed: every `ask_in` is alone in its thread, no
  trip is in the coming-up window, no two meetings overlap today/tomorrow, no maintenance window
  joins a trip, no failing job's last failure is under 24 h old (the alert storm is dated 11-16).
- **The state's verdicts are only the wider's and one older deadline.** `proactive.json`
  `verdicts` (4, all keep): three `wide:task:…follow` (D458's spotted leads, judged by code's
  `preBar`, not a second model call) and the 11-23 `deadline` (by `code`). `spots` is empty,
  `cross.seen` empty, `day.said` 0 today. The two account candidates that existed on 11-26/27
  left no verdict at all: the over-budget filter removes them before the judge.

## 2. Why nothing passed: the caps and filters, in the order that kills

1. **The month-token cap is the main cause** (design/connectors.md §10, "at the budget that
   source drops to 只说急的"). Once `overBudget(conn)` is true (2M default, spent almost
   entirely by the triage reads of one active mailbox):
   - `judged()` drops every non-urgent candidate whose sources are all over budget
     (`sourcesOver(c) && !c.urgent` — `engine.ts`), so the two live `waiting_on_you` candidates on
     11-26/27 (and everything else from the mailbox) never reached the note, and the morning note
     had only the pile and the source-free `next_step` (wide candidates hold `facts: []`, so they
     are not source-bound and survive). (The 11-17..11-23 notes show mail finds still being said
     after the budget line, and the 11-23 `deadline` was non-urgent — those days' builds differed;
     the effect of the filter in this tree is what the 11-26/27 pair demonstrates.)
   - `toLedger()` stops reading the source entirely (`if (overBudget(cid) && why !== "first")
     break;` — `engine.ts`). The mailbox was still fetched every 10 minutes, but nothing was
     triaged. **Worse, the unread items were handed back as nothing, so the watcher marked them
     seen and advanced the checkpoint** — two weeks of mail (11-17..11-30) were silently consumed
     without a single triage call and are never looked at again. That is the code bug this change
     fixes (see §5); even the urgent lane (`只说急的` promises "only urgent goes") went blind for
     anything arriving after the cap, because urgency is only ever detected from facts, and new
     facts stopped existing.
   - The 只说急的 line was said once on 11-16 and never again; the Accounts card shows
     「这个月用了 100%」 but nothing else surfaces that the funnels are dark.
   - By 11-28/29 even the budget note would have been empty: with the asks past the stale line and
     no new reads, `detect()` finds zero candidates (VERIFIED above), so those two days were
     genuinely nothing-to-say — the silence was the frozen ledger's, not the filter's.
2. **The bars were not the culprit** (VERIFIED in code). Under 有用就说 (hel's mode,
   `proactiveBy: "chosen"`), offers are gated by `OFFER_FLOOR` 35, not by the per-kind interrupt
   bars; `waiting_on_you`'s bar of 80 (raised by the author's holds on 11-13..11-18) only gates
   the "now" rung. The candidates had costs 45–90 — the floor didn't drop them.
3. **The shadow's `[]` is the *right* answer to a starved input.** The cross pass (D502) reads
   only the ledger's "can-meet" types (booking, renewal, payment, commitment, change, meeting,
   service, billing, plan), and on 11-29 the shown 39 were: 3 future meetings, 2 past meetings,
   1 past booking, 1 payment, and **32 of 39 rows were one stale 11-16 monitoring-alert storm**
   (ALERT/RESOLVED pairs for the same two jobs, plus deploy failures). One mailbox, no trips, no
   renewal due, nothing cross-source — the model's `[]` (5 output tokens) is correct. The events
   the shadow *should* be catching for this person (a job that keeps failing — the service
   detector's shape; a PR stuck waiting for CI; a Keep's rounds stopping) are either not in the
   fact types it sees or aged out because reads stopped.
4. **Missing inputs — the person's real work never reaches the offer or the shadow.** The 4
   days held 38 of the person's messages, 25 `task_open`s, 11 Keeps, 600 open to-dos in the pile,
   and a Bridge delivery the person asked about. None of the pile, the Keeps, the Bridge or the PRs
   enters the ledger, the cross pass, or the wider's inputs; only a Ducter task that finishes with
   an open follow-up issue becomes a `next_step`. (Per-partner offers are being built in another
   run; not touched here.)

## 3. What the person did and asked in the four days (counts, VERIFIED)

- **38 user messages**: rules and steering (how reviews are approved, which work goes to the PR
  babysitter), and five asks a partner should have answered before being asked — why the
  babysitter had silently stopped on a PR; why a colleague's Bridge request never arrived;
  "what are the five things waiting?"; whether two billing fixes had converged; where the
  automatic PR-review loop had gone.
- **25 tasks opened** in the four days (31 through 11-30): bug fixes and PR hand-offs on the
  team's own repos, plus the loops' own rounds.
- **11 distinct Keeps** in the Log's `keep` events: two loops (a PR-review loop and a reading
  digest) and babysitters for single PRs and fixes.
- **The PR-review loop paused on its own budget** (11-27 10:51, again 11-28): the person had asked
  at 09:49 what happened to it. (This is the *Keep's* budget — D511 — a different cap from the
  source budget, but the same shape of silent stall.)
- **The pile**: 600 open to-dos from the task source, including a reported credit loss during a
  failed migration and a set of stalled background jobs.
- **Ducter's own PR watch and the to-do source were loud the whole time** (`owned_news` 637
  events in the four days, 579 of them "first look / quiet", the rest CI and merge news;
  `source_seen` recorded new to-dos and closures) — the developer's world streams through the task
  sources and Ducter's own tasks, and none of it feeds the ledger, the wider or the shadow.
- **The waiting room**: 16 person-addressed asks sat in the ledger; five were said in the 11-17
  note, and after that none ever reached a note again.

## 4. Five concrete offers a great partner would have made (INFERRED from the above, each with its next step)

1. **The PR-review loop went quiet — tell the person, don't wait to be asked.** A morning line on
   the 27th: 「自动 PR 评审这轮预算用完了，暂停了；要我把循环预算提上去，还是先停一周看看？」
   (next step: Go raises the budget / pauses).
2. **A PR waited on CI and approval for a day; the babysitter's rounds stalled silently.** A partner
   that reads the Keep's rounds would say: 「这个 PR 的 CI 还红着，babysitter 两轮没推进了，要我去看看
   卡在哪吗？」 (D458's `next_step` shape; the input is the Keep's round log, which wider doesn't read
   today).
3. **"五个在等的是啥？" should never have needed asking.** 16 person-addressed asks were waiting in
   the ledger. A morning line naming the five oldest and asking which to answer first (next step:
   Go drafts a reply — the draft path already exists).
4. **The colleague's Bridge request was held, then let go.** The Log shows the message `held` on
   11-25 and `muted` on 11-26 — let go, not lost. A partner that noticed the held message would
   offer to take it now.
5. **The billing fixes and the reported credit loss.** A partner would pre-empt with "both fix PRs
   merged — close the issues?" and "the failed migration lost credits — check whether they came
   back?"

## 5. The bug fixed, and A and B built (VERIFIED, failing tests first)

**The bug: over-budget looks marked unread mail as seen and lost it.** In `toLedger`
(`packages/core/src/proactive/engine.ts`), the batch loop's budget break dropped the remaining
batches without handing them back: `intake` returned an empty `pending`, so `watch.ts`'s `tick`
marked the fresh items seen and advanced the checkpoint past them. On hel this ran for 14 days
(11-16 → month end): the mailbox was fetched every 10 minutes, nothing was triaged, and the skipped
mail can never be read again (the 60-day look-back is marked done; pending keeps items only 3
days). Fix: on the break, hand the unread batches to `later(...)` (the path a failed read uses), so
the watcher keeps them pending and pins the checkpoint (`packages/core/test/
proactive-budget-look.test.ts`, 2 tests: both fail on the old code, pass after).

**A, built (the accepted decision, D729, merged with B).** The month budget is the person's
setting (`proactiveBudget`, Settings › Notifications › 每月额度, 2M / 4M / 8M / 不限, read live,
0 = no limit); the default is 4M because this home's heavy mailbox spent 2M in 21 days (~95k a day
→ ~2.9M a month). At 90% of the budget the normal funnel stops but a real urgent lane keeps
reading: stage1's code rules pick the mail that can be urgent, at most 20 items and 20k tokens a
day, and only urgent finds are said from it; nothing is marked seen unread; the reserve's end is
said once too; when the month rolls a source the cap silenced gets the D226 catch-up look; and the
cap is said once, plainly, with a card whose Go raises the budget to D650's clean next number.
**B, built:** `crossFacts` no longer shows `service` facts whose `what` is `resolved`, and a daily
shadow pass whose shown rows are identical to the last one's is skipped (`skipped: "unchanged"`; an
asked pass always answers).
Core tests: `proactive-budget-lane.test.ts` (the setting and its default, the urgent lane reading
an outage and not a lunch ask — and reading that ask once the budget is back, the 20-item day
ceiling, both lines once each, the card's Go setting 40k and nothing asking twice, the month roll's
catch-up reaching 40-day-old facty mail), `proactive-budget-look.test.ts`, `proactive-cross.test.ts`
(resolved incidents out, the unchanged daily pass skipped, an asked pass answering, a changed fact
asked again), and `proactive-learn.test.ts` updated for the two lines and the card. Web:
`budget-255.test.ts` (the words zh/en and the Mac's table, the row from the shared controls and only
while noticing is on, the find entry and its synonyms on both clients); the Mac's
`TestBudgetRow255` and its shots.

How to see what the spotter and judge were asked and answered (they are not logged raw): the
judge's verdicts live in `proactive.json` → `verdicts` (key, content hash, keep, text, by
model/code); the spotter's per-lead answer exists only as *offers* (the morning note) and as
remembered "no"s (`proactive.json` → `spots`); the model's raw text is not persisted — the
`look_used` events show the run happened, its model and its output-token count (the cross answer
was 5 tokens = `[]`), and a dry replay in a scratch folder (`ducter proactive replay`'s engine on a
scratch dataDir) is the way to read a raw answer without touching the home. The shadow's skipped
passes now carry their own reason in `shadow_finds` (`budget` / `no_facts` / `no_model` / `failed`
/ `unchanged`), and `ducter proactive cross` prints it.

**C is deferred** to `design/todo.md` ("after persoffer lands"): feeding the pile, the Keeps and
the Bridge into `wider`/`cross`.

## Implications for Ducter

The proactive funnel is only as alive as its inputs: one watched source, a code-only budget that
kills both offers and reads for the rest of the month, and a shadow that faithfully asks a frozen,
stale, single-mailbox fact set. Two things are unambiguous: unread mail must never be marked seen
(now fixed with tests), and a funnel that goes dark for half a month must say so plainly and keep
an urgent lane (built as D729). Feeding the developer's own world (to-dos, Keeps, PRs, the Bridge)
into the offers is the next decision, deferred to `design/todo.md` until persoffer lands. The aha
the shadow was built for (D502's "how did it know") cannot exist while the fact universe excludes
the person's actual work.

---

**Summary (short):** On hel 2026-11-26..29 the proactive pipeline was empty by cascade: the only
watched source (one mailbox) crossed its 2M-token month budget on 11-16; every mail and calendar
candidate was then filtered (non-urgent from an over-budget source), reading stopped, and — the bug
fixed here — unread mail was marked seen and lost, so even the urgent lane went blind; the shadow
daily asked the same stale 38–52 facts (most of them one 11-16 alert storm) and the model correctly
answered `[]` (5 output tokens); and the person's real surface (600 open to-dos, 11 Keeps, PRs,
Bridge) never enters the ledger at all. A great partner would have offered: the paused PR-review
loop (before being asked), a babysat PR's stalled CI, the people waiting (16 asks sat unoffered),
the held Bridge request, and the billing follow-ups. Fix: over-budget looks keep their unread mail
pending (tests first, 2 fail → 2 pass), and D729 is built: 每月额度 as the person's setting (4M
default), a real urgent lane over the cap, the month roll's catch-up, the once-only raise card, the
shadow's unchanged-set skip and resolved facts out of the prompt. C (widen the inputs) is in
`design/todo.md` after persoffer. No prompt was changed, so no partner eval is owed.
