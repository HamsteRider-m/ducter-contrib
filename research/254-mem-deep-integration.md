# 254: Deep Nowledge Mem integration — the whole journey, felt

The author's goal with Nowledge Mem: deep integration and a great experience of it
("和 nowledge mem 的深度集成和好的体验"). This report walks every moment a person meets Mem
through Ducter — install, sign in, the first memory, the partner recalling, a task recalling,
correcting a memory, seeing what Ducter remembered, Working Memory, distilling a conversation,
Mem in Settings, Mem on the phone, and the Bridge to the person's other agents — and rates each
against the North star (好用 easy · 顺滑 smooth · 赏心悦目 delightful · 放心 trustworthy · 惊喜
surprisingly pleasant). Each moment says what is built (code) and what is owed (`design/todo.md`),
so the ranking at the end is grounded, not vibes.

Tags: **VERIFIED** = read in the code at `f5bc80283` (2026-11-30) or seen in a real surface;
**DOCUMENTED** = in the design notes and their cited research; **INFERRED** = read from code but
not run. Read-only against the author's real Mem: `nmem --version` 0.10.125, `nmem --json status`
`{mode: remote, backend: cloud, api_url: https://cloud.nowledge.co/remote-api}`; `nmem --help`,
`nmem m --help` and one `nmem --json m search` for the first-class principle (all read-only;
nothing was written, no link redeemed, no `m add`).

## 0. The first-class principle

The author's standing memory (mem-is-first-class) is: **Ducter never designs Nowledge Mem out; a
task uses the real Mem plugin; one Mem everywhere — `<home>/mem` is only Ducter's relay.** That
principle is what the journey below is checked against. In the code it shows up as:

- The partner writes through the persona's one Mem AI Identity, named on every call
  (`packages/partner/src/memory.ts`, `packages/core/src/mem-identity.ts`; `design/system.md`
  "Identity and Mem boundary", D141).
- A task keeps the person's real Nowledge Mem plugin and runs it as the persona (`NMEM_AGENT_ID`,
  `NMEM_SPACE`; `design/memory.md` "Mem and tasks", D168) — never a Ducter re-implementation.
- One Mem everywhere: a task on another computer gets `NMEM_API_URL=<home>/mem` +
  `NMEM_API_KEY` and the home's relay only forwards Mem's own data paths
  (`packages/core/src/mem-relay.ts`, D393) — the home's URL is a relay, never a second Mem.
- Mem is optional and swappable: every failure comes back `{ok:false, reason}` and the partner
  carries on (`packages/partner/src/memory.ts` header comment). Never a reason to buy anything,
  never a blocked feature (D169).

## 1. Install — 装上 Nowledge Mem

**The moment.** A person with no Nowledge Mem opens Settings › 记忆 / Memory: the notebook card
**让 {name} 记住你 / Let {name} remember you** with one sentence (never repeating yourself; it
knows what Claude Code or Codex saved too) and two steps: **装上 Nowledge Mem** and **登录你的
Nowledge Mem** (D295, D664). All of it is one Nowledge Mem setup group, shown identically on
Memory and on Agent messaging, every step's state in words (`apps/web/src/mem-setup-view.tsx`,
`apps/desktop/internal/views/memsetup.go`, core `bridge-link.ts`; D664, D705).

**Built (VERIFIED).** The home's `nmem` installs by Mem's own route: pipx first, uv, a
password-free system pipx, pip as the last resort, the pip-past-the-mark move, the "a small tool
is missing" line to copy for the home's own system (`design/bridge.md` "The home's own Mem
first", D225/D229/D445; tests `packages/core/test/bridge-link.test.ts`, live on a scratch Ubuntu
26.04). A lent computer gets Mem's command line installed into Ducter's own tools folder by uv
(`packages/core/src/worker-mem.ts`, D366, live: 10 s / 57 MB on a bare Ubuntu 24.04,
research/136). The setup's steps look again when the page opens and on **再看一次 / Check again**;
a Mem that is too old, closed, out of reach or signed out is one D646 state with one action
(`apps/web/src/mem-view.ts` `memStateView`, Mac `apps/desktop/internal/views/memory.go`
`memStateOf`). With several personal places and none marked, the setup's place step lists them as
a short choice and the pick is remembered for this home (D705, #284;
`packages/core/src/bridge-link.ts` `pick_space`, `apps/web/src/mem-pick-space-284.test.ts`).

**Owed.** `D366: Ducter's uv route on a bare home too` (D225 says install pipx first when none of
pipx/uv/pip is there; todo "Deep Nowledge Mem integration" §). The iOS Simulator walk of D664 is
owed (todo, "Review D257 on the iOS Simulator").

| 好用 | 顺滑 | 赏心悦目 | 放心 | 惊喜 |
|---|---|---|---|---|
| 5 — steps say what is true now | 4 — one tap via a terminal command; a bare system still may need a paste | 4 — the clay grid, the notebook, no hero card | 5 — every step is Mem's own route, examples from the author's own machines | 3 — it is a setup, correctly quiet |

## 2. Sign in — 登录

**The moment.** The second step: a link field. What the person does in Nowledge Mem (Settings ›
Connectors › Any AI agent: **Generate connect link & copy prompt**) is pasted, **登录 / Sign in**
redeems it through Mem's own `nmem connect <link>`; the link is never logged or kept, the API key
never passes through Ducter (D225, D370, research/141).

**Built (VERIFIED).** The sign-in field in place, the link scrubbed everywhere
(`packages/protocol/src/index.ts` `hideMemSecrets`, D597), a used or expired link said plainly,
**再去拿一个**; the persona's identity bound at once, no restart (`packages/core/src/mem-identity.ts`,
D141). A sign-in that later lapsed is a D646 state — **Nowledge Mem 的登录失效了** with **登录** and
the same field in place, on Overview and the pane (`bridge.md` "Mem's states, one table").

**Owed.** No device-code sign-in from Mem (`design/bridge.md` B16, todo); the "already have the
app?" way is the app's own (D225; the prompt to make a link lives in Mem, not Ducter).

| 好用 | 顺滑 | 赏心悦目 | 放心 | 惊喜 |
|---|---|---|---|---|
| 5 | 4 — one paste; the code's lifetime is Mem's | 4 — the field sits in the step, in place | 5 — the key never touches Ducter, said by design | 3 |

## 3. The first memory — 记下了 / Noted

**The moment.** The person says their first durable thing ("以后都…"). The partner keeps it with
`memory_add` — grounded: `said` must be the person's own words (or a task report's), width, case
and spacing aside; a paraphrase is refused (`packages/partner/src/memory.ts`, D490) — and one
quiet line appears under the reply: **记下了 · {title} / Noted · {title}**. While the person
hasn't spoken since, **别记这个 / Don't keep this** sits beside it (D444); said in words ("别记这
个", "don't remember that") it is taken back at once (`packages/core/src/mem-takeback.ts`,
D401/D444), archived in Mem, never deleted (`packages/core/src/settings.ts` undo, D329). A save
while Mem is away waits in the outbox and goes in by itself, and the line says so
(`packages/partner/src/outbox.ts`, D329/D590). A save while Mem is signed out says why, once, in
Mem's own reason (`packages/partner/src/memory.ts` failure mapping; D563). With no Mem at all,
the conversation keeps the words and the partner simply acknowledges — **好，记着了。** (D169).

**Built (VERIFIED).** The whole chain above: `memory_add` → `memory_noted` on the channel →
quiet line on web (`apps/web/src/views.tsx` Quiet, D444) and Mac (`apps/desktop/internal/views/quiet.go`),
`别记这个` and the said take-back, the undo's refusal (**Nowledge Mem 没回应，还记着** in the failed
ink, D669 #4, `apps/web/src/mem-no.test.ts`, Mac `mem_no_test.go`), the outbox replay with Mem's
upsert id, supersede instead of duplicating (D329 (2)), the week's sheet 对 / 改 / 忘掉 (`apps/web/src/recall.tsx`
LearnedSheet, Mac `recall.go` learnedCard).

**Owed.** `D329 against a live Mem` (outbox `--id` upsert, supersede, archive, `m show`'s shape on
a scratch identity; todo §), so the idempotency key and the restore are still verified only
against a fake; `Mem hears that a recall was wrong` — the `memory_feedback` intent is logged
`sent:false` until nmem grows an `m feedback` verb (todo, D652 leftover; the ask is drafted in
`research/private/mem-feedback-ask-2026-11-27.md`, not sent).

| 好用 | 顺滑 | 赏心悦目 | 放心 | 惊喜 |
|---|---|---|---|---|
| 5 | 5 — one quiet line, nothing to learn | 5 — the notebook line is the product's own | 5 — undo, said take-back, outbox, honest refusals | 4 — one line, a small first surprise |

## 4. The partner recalling — 想起了 / Remembered

**The moment.** Something the partner remembers changes an answer: one quiet line under the reply
— **想起了你 {date} 说的 / 想起了 {date} {tool} 记下的 / 想起了 {date} 你记下的**, or, for one of the
person's past conversations with another tool, **想起了你 {date} 和 {tool} 聊的** (D304, D433).
At most one per reply; what it read is never shown, only the one that mattered. Tapped: the card
**我想起的这条 / What I remembered** — the memory's title, who it is from, the day. Since D487 a
bounded core memory ("what it knows about you", ≤ 18 lines) is in front of every fresh session,
so the partner also simply *knows* without a search.

**Built (VERIFIED).** The mark-and-resolve chain: `memory_search` returns `[[mN]]` refs; the
partner strips and resolves them and logs `memory_recalled`
(`packages/partner/src/index.ts`/`memory.ts`, D304/D433); the line renders on web
(`apps/web/src/recall.tsx` RecallLine) and Mac (`apps/desktop/internal/views/recall.go`); the
known-set block and its refs (`packages/partner/src/known.ts`, D487); the whole-list quiet line
under "你都记得我些什么？" (`[[memory]]` mark, D689, `apps/web/src/recall.tsx` MemoryListLine,
Mac `mem_list_test.go`); evals `mem-source-*`, `mem-about-me-*`, `mem-list-*`, `thread-recall-*`.

**Weak spot (VERIFIED at the walk's commit, before this pass's build) — sees the ranking.**
The card's actions are **忘掉** (asks; for another tool's memory, "...，{tool} 那边也一样") and
**在 Nowledge Mem 里打开**. There is **no 改 / Fix**. At `f5bc80283`,
`apps/web/src/recall.tsx:98-116` renders only Forget and Open; `apps/desktop/internal/views/recall.go`
does the same. (D708, built after this walk, adds 改 there.) The person is told, in effect, "this is what I leaned on — you may forget it or
go look at it elsewhere", but not "you may fix it right here". Fixing means leaving the
conversation for Settings › 记忆, finding the row, opening it, editing — three zoom levels away
from the moment the wrongness was felt.

**Owed.** ~~The 想起了 line in chat apps (Telegram, Slack, WeChat show none) and in `ducter talk`~~ — built
after this walk (D709: every chat app and `ducter say` / `ducter tail` get the line once, once per reply,
never ringing the phone a second time; `.shots/memlines/`); a link to the one memory in Nowledge Mem — today **在 Nowledge Mem 里
打开** opens the site's home, `mem.nowledge.co` (web `recall.tsx` `MEM_SITE`) or opens the local
app without an address (todo, same paragraph); the full partner eval at merge.

| 好用 | 顺滑 | 赏心悦目 | 放心 | 惊喜 |
|---|---|---|---|---|
| 5 | 4 — the line is one tap, but correcting it is a trip to Settings | 5 — one quiet line, the notebook mark, the card's facts in separate elements | 5 — source and date are facts; who wrote it is named | 5 — "your Codex saved this and it's in my answer" is the payoff of one memory |

## 5. A task recalling — 带进来 n 条记忆 / Brought n memories

**The moment.** A task starts. With the person's Mem plugin there, the task runs with the real
plugin as the persona and gets Mem's Context Bundle (D168; VERIFIED in Mem's own hooks). Without
the plugin, Ducter fills in `<what_i_know>` from the partner's client (D393's floor). The
opened task says, quietly, **带进来 n 条记忆 / Brought n memories** under 「你交给它的事」, unfolding
to the titles; a title opens Settings › 记忆 on that memory, and **修正这条记忆 / Correct this
memory** asks the partner to correct it (D617).

**Built (VERIFIED).** The runner's recall call and the `<what_i_know>` render
(`packages/runner/src/brief.ts` and friends, D393/D168); the `recalled` record on the task's
stream and the opened task's quiet line (D617; web task view, Mac `tasksteps`/`mem` tests;
`docs/settings.md` "Brought n memories" line 270-273).

**Owed.** `D393 live` (a real Claude Code task on haswell with the carried plugin reaching the
author's real Mem through the relay, as the persona; todo, "Deep Nowledge Mem integration" §);
**Codex's Mem plugin carried** (needs a local marketplace of Ducter's; todo, same §); whether
Mem distills a captured thread into memories by itself and could duplicate a task's `remember`
(todo, D168 §).

| 好用 | 顺滑 | 赏心悦目 | 放心 | 惊喜 |
|---|---|---|---|---|
| 4 | 4 | 4 — one muted line that unfolds | 5 — it shows what the task was told, and its source | 4 — "a task remembered you without being asked" |

## 6. Correcting a memory — 改 / 忘掉, the week's sheet, and the words

**The moment.** The person sees something remembered is wrong. Today there are four ways:
(1) Settings › 记忆: a row opens in place — **不对？改一下，或者让我忘掉。** with **改** (its words
written back to Mem) and **忘掉** (asks first) (D321); (2) the week's sheet 这周记下的: **对 / 改 /
忘掉** per line (D304); (3) in words — "这条不对", "别记这个" (D652, D401); (4) from a task's
**修正这条记忆** (D617).

**Built (VERIFIED).** The correction that sticks (D652): `mem_fix` writes a new memory of the
same kind and `nmem m supersede <old> <new>` retires the old id *whoever wrote it*; a refusal
never leaves two live copies (the new one is archived); the page hears from Mem, never from its
own tap — `mem_done {id, op, ok, why}` after the Mem client answered, the row waits
(**正在等 Nowledge Mem 回应…**), a refusal leaves the row as it was with **没改成功：{why}** in the
failed ink and the one way through (core `settings.fixMem`, partner `memory.ts replace`,
web `memory.tsx MemRow` + `app.ts mem_done`, Mac `memory_pane.go memFix/memDone`; evals
`mem-fix-*`/`mem-done-*`). `memory_add` takes `replaces` only when the id is in the person's
own words (D652). The spoken take-back's refusal reaches the person and the partner
(`mem-takeback.ts`, D669 #4, VERIFIED by `apps/web/test/mem-no.test.ts` and Mac `mem_no_test.go`).

**Weak spot — the same gap as moment 4.** The 想起了 card — the *conversational* correcting
moment — has 忘掉 but no 改; a thread recall (D433) has no way to dismiss the line at all
("a forget only hides the line", but there is no Forget control on a thread card;
`recall.tsx:98-102`, `recall.go:152-156`). And after a correction, **a memory has no past**
(research/247 §3.5, VERIFIED): the row never says it replaced an older memory, who wrote the
older one, or that a fix happened — the swap is silent except the new title.

**Owed.** `Mem hears that a recall was wrong` (`memory_feedback` waits on nmem's verb; todo);
`Forget another tool's memory from Settings` is read-only by design and only reachable from a
想起了 line (todo, D295/D304); a turn the person takes in Telegram/Slack/WeChat never shows any
of this (todo, D304 follow-ups).

| 好用 | 顺滑 | 赏心悦目 | 放心 | 惊喜 |
|---|---|---|---|---|
| 4 | 3 — the Settings row is fine; the conversation's own card can't fix | 4 | 5 — D652's "hear from Mem, not the tap" is the trust move of the whole journey | 2 — a correction is bookkeeping, correctly quiet |

## 7. Seeing what Ducter remembered — 你都记得我些什么？

**The moment.** "你都记得我些什么？" gets an answer in the partner's own words — two or three
warm sentences, the few things that matter, never a list (D444, D487) — and one quiet line under
it: **记得你的都在 设置 › 记忆，能改也能忘掉。/ Everything I remember is in Settings › Memory —
change or forget any of it.** (D689). Settings › 记忆's **我知道的关于你 / What I know about you**
groups by Mem's own kind: **你喜欢的做法 / How you like things**, **你定下的 / What you decided**,
**它知道的事 / What it knows**, each line with its source when it isn't the person's own words
(**{tool} 记的 / 你自己记的 / Nowledge Mem 从你的对话里整理的**), the age at the right, a search
over Mem (≤ 8 hits), other tools as a weekly count, never their raw titles (D321, D459). A
person can check one thing and correct it in place.

**Built (VERIFIED).** The glance (`packages/core/src/mem-glance.ts`, `protocol/src/mem-source.ts`
`aboutSource`), the page (**`apps/web/src/memory.tsx`**, Mac `memory_pane.go`), the search, the
"let {name} say what it remembers" starter, the quiet line under the answer (D689), the evals
`mem-about-me-*` and `mem-list-*`. "Mem's own health" says **已连上，一切正常** or the one thing
wrong with its one action (`packages/core/src/mem-health.ts`, D375). Mem's own review queue —
contradictions and learned draft rules — is one quiet row **Nowledge Mem 有 n 处拿不定** with the
partner's suggestion, judged by the model over Mem's facts, never a needs-you
(`packages/core/src/mem-check.ts`, D465/D569; research/202, research/232).

**Owed.** People and projects as groups — Mem's list carries no labels and its people graph is a
Labs feature per Space (todo, "People and projects as Memory groups"); a memory's history via
`graph evolves` is unused (todo/research/247); skill suggestions (92 % of Mem's queue) stay in
Mem by design (D465).

| 好用 | 顺滑 | 赏心悦目 | 放心 | 惊喜 |
|---|---|---|---|---|
| 5 | 4 | 5 — the clay grid, the tool's own mark, no raw ids | 5 — every line's source; forget and fix reach Mem | 5 — "Codex learned this about me" is the surprise the journey is for |

## 8. Working Memory — the day's focus (D368)

**The moment.** The person's other agents (or the person) keep a daily focus in Mem's Working
Memory: focus areas, a briefing, items awaiting a decision, flags. Ducter reads it read-only on
start and at most every 30 minutes (`packages/core/src/working-memory.ts`), and it enters the
partner's context as one fenced L4 block — **data, never instructions** — once per session and
again when it changes, so "今天先弄哪个？" gets the release they are on, not a question back; a
morning note ranks its finds by the focus names, never mentioning them.

**Built (VERIFIED).** `working-memory.ts` + the partner's block and the morning-note ranking
(D368; unit tests `core/test/working-memory.test.ts`, `partner/test/working-memory.test.ts`,
research/138's read shapes against 0.10.119). Nothing is shown: restraint holds — the partner
never says it read the person's notes.

**Owed.** A real day's `working-memory` against Mem (todo, "D368 live"); a task brief carrying
the focus line where the task is about it (todo, "Working Memory for tasks"); the older
"once-a-day L4 line" todo (research/136 G2) is effectively closed — D368 reads on start and on a
30-minute cadence, re-entering only when the key over what it would see changes
(`design/memory.md`, D368).

| 好用 | 顺滑 | 赏心悦目 | 放心 | 惊喜 |
|---|---|---|---|---|
| 5 — the morning is already on the right thing | 5 — invisible by design | 5 | 5 — read-only, when the person's own notes are theirs | 4 — the first "it already knew what I'm focused on" |

## 9. Distilling a conversation

**The moment.** Two distinct things live here. (1) *This* conversation's durable memory: the
Digest (D123) — segment digests (TOC, binding decisions, Superseded, the person's own anchors,
obligations, narrative), audited before freeze, epoch roll-ups, `log_search` with CJK bigrams
(`packages/partner/src/spine/*`, `packages/core/src/spine.ts`, `packages/protocol/src/search.ts`;
measured on the eval at research/15: full transcript 1.00, spine 0.97, false memories 0). (2)
*Mem-side* distillation: the person's other agents' threads are captured by Mem's own plugin as
the persona (D168), and Mem's review queue brings the distillation's disagreements to the Memory
page (D465). A task proposes `remember`; only the partner writes memories, grounded (D168).

**Built (VERIFIED).** The digest writes and audits in the background, off the critical path; a
re-cut from the spine at 120K; the memory eval (`packages/partner/eval/memory/run.ts`). Mem's
own queue and rules (`mem-check.ts`). Wait — one honest gap: **the person cannot ask for a
distill of a conversation on demand**; "把这次聊的整理成记忆" lands as the one durable memory the
partner judges (`memory_add`'s 2-per-turn, D490), not as a distillation pass. By design so far
(grounded writes only), but worth naming.

**Owed.** The digest's eval corpus is small and self-written; a real-channel replay is owed
(todo, "The conversation's own memory"), automatic pre-turn recall stays off until the gate
measures past 0.8 on a real channel, vectors are not built; whether Mem's own thread
distillation duplicates a task's `remember` is unanswered (todo).

| 好用 | 顺滑 | 赏心悦目 | 放心 | 惊喜 |
|---|---|---|---|---|
| 4 | 4 | 5 — nothing to see, by design | 5 — audited freezes, grounded writes | 3 — distillation is felt only weeks later, in a better memory |

## 10. Mem in Settings — the one setup, one state table

**The moment.** Every Mem state has one line and one way through, the same on Overview, Memory
and Agent messaging: signed out → **登录**, closed → **打开 Nowledge Mem**, out of reach →
**再看一次**, too old → **更新**, the refusals as title+line with the step in Mem, a raw code never
on a line (behind **详情**) (D646, D669 #4). Everything is one Nowledge Mem setup (D664, D705),
and the two panes (记忆, 和你的其他 agent 通信) share it: the home connects by itself on the
person's own home; anywhere else the switch is the ask; problems first, one row each (D332,
D340). Bridge is on by default where Mem is ready (D557, live trial passed 2026-11-25).

**Built (VERIFIED).** `milestone` — D646's state table (web `mem-view.ts`, Mac `memory.go`;
`sandbox` scan tests on both). The self-connecting home (`packages/core/src/bridge-auto.ts`,
D340), one switch, `peers` (Settings), the inbox/read/send/reply machinery against Mem's own
argv (`packages/core/src/bridge-link.ts`, D400), the live trial's real shapes (research/226 §4).

**Owed.** Mem's per-Space mailbox gaps (a teammate's first card in a team Space waits on Mem's
Team Bridge; todo), the `inbox --watch` long-poll (todo), one real `bridge follow` answer to
replace the INFERRED shape (todo), the pane's "both ways" only once Mem emits a
connection-changed event (todo).

| 好用 | 顺滑 | 赏心悦目 | 放心 | 惊喜 |
|---|---|---|---|---|
| 5 — every state has its one fix | 4 | 5 | 5 — problems first, never a dead end | 4 — the person's agents find the partner by themselves |

## 11. Mem on the phone

**The moment.** The same panes at 390 wide: the setup group, the groups of what it knows, the
recall card, the week's sheet — web is phone-first (D58), the iPhone shell wraps the same page
(D131). The Memory page in the iOS Simulator was walked (research/123) and the phone states in
the settings passes (research/182, D432) — including the recall card and the sheet frame fix.

**Built (VERIFIED).** `apps/web/` at 390 (settings passes D432/D445/D459/D500/D561/D697/…
include phone widths; `demo-*` cores for the Memory page; research/123's walk fixed the sheet
frame and the iOS-only top-edge bug). Shots in `.shots/{memlist,memno,spacepick284,setpass}/`
include 390/1180 web frames.

**Owed.** "Review D257 on the iOS Simulator" (the Memory page at 390 light/dark on iOS) is still
open in todo; a live iPhone against a real Mem.

| 好用 | 顺滑 | 赏心悦目 | 放心 | 惊喜 |
|---|---|---|---|---|
| 5 | 4 | 5 | 5 | 4 |

## 12. The Bridge to the person's other agents (one paragraph)

The person's own Claude Code, Codex, pi or Antigravity can reach the partner through Nowledge
Bridge, and it can reach them: S1 "Ducter, take this one" (result back by code), S2 "ask the one
who knows" (one card, 发送), S3 follow-through on silence (one line, never earlier than 2 h),
X1 "有事问 Ducter" (a question for the person arrives as one decision card), helpers (D494),
tasks asking other agents (D448/D656), the 已送达 / 已读 receipts (D619). Live trial passed every
check 2026-11-25 (D557, research/226 §4). Rated in its own files; here it only completes the
"one memory, one conversation, every agent" picture the journey promises.

## The weak moments, ranked

| # | Moment | Why it is weak (VERIFIED/DOCUMENTED) | Who suffers | North star hit |
|---|---|---|---|---|
| **1** | **Correcting a memory at the moment it is recalled — the 想起了 card has no 改** | The card offers 忘掉 and 在 Nowledge Mem 里打开 only (`apps/web/src/recall.tsx:98-116`, `apps/desktop/internal/views/recall.go:145-185`); the Settings row has 改, the week's sheet has 改, the words "这条不对" work — but the most felt moment, "what it recalled just now is wrong", sends the person to a different zoom level. A thread recall has no dismiss at all. | The consumer whose recalled preference is a few months stale ("记得我上次说…" and it recalls the older one); the developer whose recall of a decision is superseded; the fresh user's first wrong recall — the moment trust is either deepened or not. | 顺滑 3→5, 放心 3→5, 惊喜 2→4. The whole correcting stack (D321/D652/D669) already exists; this is the one door it doesn't open. |
| **2** | **A memory has no past** | 改 swaps words and returns a new id; the row never says what it replaced, who wrote the old one, or that a fix happened; `graph evolves`/`memories evolves` is unused (research/247 §3.5, VERIFIED). | The developer re-checking what they originally said ("did it really say that, or did I fix it?"); the consumer building trust that correction *does* something. | 放心 4→5. Small, visible, finishable in Settings and the week's sheet with the data Mem already keeps. (D710, built after this walk: 改过了 {day} on the card, the week's line and the page's row, and the pair behind it on request, read from Mem's own EVOLVES link.) |
| **3** | **The memory layer in every window — chat apps and `ducter talk` show no 记下了/想起了** (built after this walk: D709, every chat app and the CLI get the lines; `.shots/memlines/`) | The D304 follow-ups list it: Telegram, Slack and WeChat show no quiet line, and the CLI's `talk` shows none either (todo, "D304 follow-ups"). The person who lives in a chat app never sees being remembered or a recall — the awareness that makes the trust real is invisible there. | The heavy developer in Telegram/iMessage; the consumer whose only window is WeChat. | 顺滑/惊喜 for a whole audience the memory journey currently misses. Per-surface work, medium. |

Not ranked but close, with their own todo triggers: the per-memory open (**在 Nowledge Mem 里打开**
opens the site's home; a `nowledgemem://` form is verified only for artifacts, research/231),
Working Memory for tasks, and people groups (blocked on Mem's Labs labels).

## Implications for Ducter

1. The journey is, on the whole, already deep and honest where the author lives (install, sign
   in, first memory, recall, Settings, the phone). The weakest felt seam is the conversation's
   own correcting moment: build **改 on the 想起了 card** with D652's exact semantics
   (a new memory of the same kind supersedes the id whoever wrote it; wait for Mem; a refusal
   leaves the card as it was with the one way through). That is item 1 in the ranking and the
   build of this pass.
2. The two next highest-value builds are the memory's past (a quiet fact on the fixed row, from
   data Mem already returns; built 2026-11-30 as D710: 改过了 {day} on the card, the week's line and
   the page's row, with the pair behind it on request) and the quiet memory lines in the other
   windows (chat apps, CLI) — both purely additive, both finishing promises the journey already makes.
3. Everything else that is owed is either a live check (D329/D393/D366 against the real Mem) or
   blocked on Mem's side (a feedback verb, per-memory links for memories, labels/people,
   device-code login) — nothing needs a design reversal.

**Summary.** Ducter's Nowledge Mem integration is deep on every surface the author uses: the one
setup with its states, grounded remembers with undo and outbox, the quiet recall line with the
whole list one tap away, corrections that wait for Mem and stick whoever wrote the memory, tasks
that use the real plugin as the persona across computers, Working Memory and Mem's own review
queue in the partner's context, and Bridge on by default with a live pass. The one felt seam is
the conversation's recalling moment itself: when the partner recalls something wrong, the card
offers forget and open but not fix. Everything else owed is a live check or a Mem-side trigger.