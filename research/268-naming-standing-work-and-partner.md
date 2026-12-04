# 268: Naming the Keep (standing work) and the partner

2026-12-04. For the author's call; no decision is recorded here. The author asked (zh): 「我们的
automation 有没有可能有绕开的名字」 and 「partner 有可能有更好的名字么？」. Both objects run through
AGENTS.md's metaphor process: candidates, a mapping table with false implications, a scored
rubric, a comprehension test, a recommendation.

**Status of the evidence.** The glossary collisions below are VERIFIED by reading
`design/product-model.md`, `design/decisions.md` and `docs/` on this branch (a01b6e4b6). The
comprehension test is **INFERRED**: `ANTHROPIC_API_KEY` was not set and `claude -p` was ruled out
(it would use the author's sign-in), so the raters are the author of this report reasoning as
three explicit personas. That makes the test a structured self-check. It is not evidence from
other people, and it is biased toward the candidates its author proposed. **Human raters are owed**
before either name ships (protocol in §4).

Sources read: `motivation.md`, `design/positioning.md`, the glossary (`design/product-model.md`
§1), `design/standing-work.md`, `design/personas.md`, D88, D309, D494, D507, D511, D525, D829,
research/221 §3 (the first naming test for the Keep, with haiku raters), research/266.

---

## 1. Object 1: the Keep

### 1.1 What it is, in the user's terms

The Keep is work Ducter keeps doing for the person, with no single moment when it is done:

- a daily research digest (clock);
- a PR babysitter that takes each PR handed to it and holds it until it can merge (event, one
  item at a time, an end condition per item);
- a loop until a goal is met (same task, rounds, a goal the model judges);
- a marketing scout that finds threads worth replying to (clock, judgment about what matters).

Its true parts (D511): wakes (a time, a rhythm, something arriving, something changing), an
optional goal judged after each round, items, rounds, asks with defaults, rules, a life (on,
paused, done, ended). **The intended meaning** a name has to carry: *it keeps going on its own,
wakes by time or by event, can finish when its goal is met, and uses judgment, asking you when it
must.*

**Who meets the name, and where** (User first):

| Who | Where they meet the word | What they need from it |
|---|---|---|
| Heavy multi-agent developer | Tasks' section, a Keep's page, the partner's lines, and now `.ducter/<dir>/<name>.md` in a team repo next to `.github/workflows/` and `.claude/agents/` (D829) | Tell at a glance that this file makes Ducter keep doing something, not run once, and not a CI step |
| Consumer personal-AI user | Tasks' section, the partner's lines ("your fare watch found…") | Something that keeps an eye on a thing for them and tells them when it matters; warm, safe |
| Fresh user | Only by asking ("keep an eye on this fare until I book") and then seeing it listed | No concept: the word alone says "this keeps going for you" |

**Where the word appears today** (VERIFIED): no noun at all. D525 (2) made the state the label,
**看守中 / Looking after**, and ruled that 看守 alone is never a label (as a noun it reads as a guard,
看守所). The partner's verb is 照看 / look after. Internally it is `Keep`; the repo directory is
`.ducter/keeps/` (research/266, D829). The user docs meanwhile use four words for the one object:
"routine" (`docs/waiting-and-routines.md`), "standing job" (`docs/settings.md:251`), "helper"
(`docs/settings.md:595`) and "Looking after" (both). A single noun is owed whatever wins.

Two findings before the candidates:

1. **The current pair is not a clean translation.** 看守 means to guard or keep in custody;
   "Looking after" means to take care of. A Chinese reader and an English reader are told
   different things (VERIFIED by the glossary row's own wording, INFERRED as to readers).
2. **In a sentence the category word is mostly not needed.** The partner names a Keep by its title
   ("「每日研究」今天找到了 2 篇"). The category noun carries weight in four places only: the Tasks
   section heading, the @ list's group, the repo directory with its docs, and the moment one is made
   ("好，开了一个…"). The candidates are judged mostly there.

### 1.2 Candidates

Twelve considered, three of them the required kinds: the current name, the literal option and the
lead's lean. Ten carried forward, five dropped with a reason.

| # | Candidate (zh / en) | Kind |
|---|---|---|
| K1 | 自动化 / Automation | The lead's lean; literal and generic |
| K2 | 看守中 / Looking after (dir `keeps`) | Current: a state used as a name |
| K3 | 例行 / Routine | Earlier name for the clock kind; still in docs |
| K4 | 帮手 / Helper | Already live for the addressable kind (D494) |
| K5 | 长期任务 / Standing task | Reuses Task with a plain qualifier |
| K6 | 值守 / Watch | On duty, keeping watch |
| K7 | 跟进 / Follow-up | Workplace verb made a noun |
| K8 | 循环 / Loop | The developer's own word ("loop engineering") |
| K9 | 长期的事 / Ongoing | **No metaphor:** beautifully literal |
| K10 | Keep / 看守 | The internal noun surfaced as is |

Dropped:
- **Agent / 智能体.** Collides with AI agents, the harnesses (D88). A Keep *uses* agents.
- **Rule / 规则.** Taken: the person's standing preferences (D372), and D525 already moved the Keep's
  "how it runs" off 规则 for this reason.
- **Job / 作业.** `job` is an internal term for any work not answered at once; 作业 reads as homework;
  "cron job" makes it a clock-only thing.
- **Errand / 跑腿.** One-shot by nature, and taken by D436 (跑腿到付款).
- **Workflow / 工作流.** `.ducter/workflows/` beside `.github/workflows/` would read as a copy of
  CI; deterministic steps.
- **Duty / 职责, Standing order, Ritual, Keeper, Daemon.** Duty and standing order are hierarchy
  ("orders", "duty roster"; in British English a standing order is also a recurring bank payment);
  ritual is culture-bound and cute; `keeper` is already D829's field for the home that runs a filed
  Keep; daemon is developer-only and reads as "demon" to everyone else.

### 1.3 Mapping tables, with false implications

Each table maps the four true examples and the Keep's states, then lists false implications per
language and collisions with the glossary.

**K1 自动化 / Automation**

| True part | Maps? |
|---|---|
| Daily digest, scout | Yes (a timed trigger) |
| PR babysitter | Partly (a trigger per PR; "until it can merge" is outside the word) |
| Loop until a goal | No: an automation does not aim at anything |
| Judgment, asks with defaults | No |
| Done (goal met) | No: an automation never finishes |

False implications. en: deterministic trigger → steps with no judgment (Zapier, GitHub Actions,
Shortcuts' Automation tab); fire-and-forget; replaces the person rather than working with them.
zh: 自动化 is a process noun (工厂自动化, 办公自动化), so it does not count cleanly ("一个自动化" is
awkward; people say 一条自动化 or 自动化任务), and it reads as a setting, not as work. **Collision:**
the glossary already shows macOS's own **自动化 › 信息 / Automation › Messages** permission in the
iMessage setup (D277), and macOS raises "Automation" permission prompts. One word would then mean an
OS permission and Ducter's standing work on the same Mac.

**K2 看守中 / Looking after** (current; `keeps` in the repo)

| True part | Maps? |
|---|---|
| PR babysitter, fare watch | Yes: 照看 is literally babysitting (research/221) |
| Loop until a goal | Yes |
| Daily digest, scout | Weak: one does not "look after" a digest |
| States | Yes (看守中 / 已暂停 / 已完成 / 已结束, D525) |
| One item, a list, a dir | No noun for one item; the dir needs the coined `keeps` |

False implications. zh: 看守 = guard, custody (看守所); passive watching rather than acting. en:
"Looking after" is warm, but it is a gerund, so there is no singular ("a looking after"). Repo:
`keeps` reads as "things kept" (pinned, retained) or a castle keep; a concept to learn. zh ≠ en
(finding 1).

**K3 例行 / Routine**

| True part | Maps? |
|---|---|
| Daily digest | Yes |
| Scout | Yes (a regular look) |
| PR babysitter | No: event-driven, per item, ends per item |
| Loop until a goal, done | No: a routine never finishes |

False implications. en: clock only; dull repetition. zh: 例行 sits in 例行公事 (perfunctory,
bureaucratic) and 例行检查; it needs a noun after it (例行任务). Repo: `routines/` reads as
"scheduled prompts", which is accurate for half the kinds only. Collision: the glossary still has
**例行 / Routine** for the clock kind (`run: fresh`), so the narrow sense would be stretched over
the whole object.

**K4 帮手 / Helper**

| True part | Maps? |
|---|---|
| PR babysitter | Yes: the kind is already called a helper (D494; the partner's own line 「开个帮手，我的 agent 把 PR 交给它盯到能合并」) |
| Daily digest, scout | Yes ("a research helper", "a scout helper") |
| Loop until a goal | Yes ("a helper that keeps at it until the tests pass") |
| Judgment, asks | Implied: a helper helps, it does not merely fire |
| States | 已暂停 / 等你 / 已完成 / 没做成 all read naturally of a helper |
| One, a list, a dir | 一个帮手 · 你的帮手 · `.ducter/helpers/` |

False implications. en and zh: **a separate being**, a second AI to talk to beside the partner
(the strongest one; it dents "you talk to one partner"); a tier of beings under the partner (small,
subordinate: not boss language, but a little hierarchy among AIs); "helper" may read as small or
childish. Repo: `helpers/` is the universal name for utility code (`src/helpers/`, test helpers),
or an agent definition that runs only when called (like `.claude/agents/`), not something that
wakes by itself. Collision: internally `helper` today means only the Keep kind with a Nowledge Mem
address (`core/src/helpers.ts`, Settings › Agent 通信 **你的帮手 / Your helpers**). Widening the
shown word means the internal narrow sense needs another name (the Keep's `address`).

**K5 长期任务 / Standing task**

| True part | Maps? |
|---|---|
| Loop until a goal (`run: same`) | Yes: it is one task in rounds |
| Daily digest (`run: fresh`), babysitter (`run: perItem`) | Partly: each run or item is its own task, so a standing task *holds* tasks |
| States | Yes, Task's own states |

False implications. A task that holds tasks (Tasks › Standing tasks › tasks: the recursion D511
removed); one session running forever. en "standing" is unclear to the consumer ("standing" as on
one's feet). zh 长期 means long duration, not "in force until revoked" (that is 常设, too stiff);
长期任务 also reads like a game's long quest or an OKR. It blurs a Keep with a task's own until loop
(D113), which stays a task.

**K6 值守 / Watch**

False implications. zh: 值守 is ops and security (值班, 无人值守): on duty, a duty roster, so
hierarchy. en: "watch" is passive observation (GitHub's Watch means "notify me"), a wristwatch, and
the glossary's waiter already has a "watch card" (D355). Maps the babysitter and the fare well, the
digest poorly; the acting half is missing in en.

**K7 跟进 / Follow-up**

False implications. en: a follow-up is one action after something (a follow-up email), and "my
follow-ups" reads as the person's own to-dos. zh: 跟进 is sales and project-management talk
(跟进客户). Maps the babysitter and the loop well (the product already says **不用跟了 / Stop
following**), the digest and the scout poorly.

**K8 循环 / Loop**

False implications. For consumers and fresh users, a loop is a repeat with no aim, or a
programming construct. zh 循环 is "cycle" or "on repeat" (循环播放). Exact for the developer.

**K9 长期的事 / Ongoing** (no metaphor)

False implications. Never ends ("always running", research/221: 一直在跑的 read as "busy, never
ends"). en has no countable form ("an ongoing"); the dir would be `ongoing/`, a mass noun.

**K10 Keep / 看守**

False implications. en: "a keep" is a castle tower, "for keeps" means forever; a concept to
learn. zh: 看守 is a guard (D525 already ruled it out as a noun). Collision: the en glossary uses
Keep as a button verb (**留着 / Keep**, **保留 / Keep it**, **Keep them**, **Keep the changes**), so
"Keep" as a noun beside "Keep" as a button is ambiguous.

### 1.4 Rubric

1–5 each, 5 best. Feasibility: 5 means nothing to rename.

| Candidate | Legible | Fidelity | Scale (one · list · dir) | States | Emotion (north star, partners) | Distinct | zh/en clean | Repo fit | Feasible | **Total /45** |
|---|---|---|---|---|---|---|---|---|---|---|
| K4 帮手 / Helper | 4 | 4 | 5 | 4 | 4 | 3 | 5 | 3 | 3 | **35** |
| K5 长期任务 / Standing task | 4 | 3 | 4 | 4 | 3 | 2 | 3 | 4 | 3 | **30** |
| K7 跟进 / Follow-up | 4 | 3 | 4 | 3 | 3 | 3 | 4 | 3 | 3 | **30** |
| K2 看守中 / Looking after | 3 | 4 | 1 | 4 | 3 | 4 | 2 | 2 | 5 | **28** |
| K8 循环 / Loop | 2 | 3 | 4 | 3 | 2 | 3 | 3 | 5 | 3 | **28** |
| K3 例行 / Routine | 4 | 2 | 4 | 3 | 3 | 2 | 2 | 4 | 3 | **27** |
| K6 值守 / Watch | 3 | 3 | 3 | 4 | 2 | 4 | 2 | 3 | 3 | **27** |
| K9 长期的事 / Ongoing | 4 | 3 | 1 | 3 | 3 | 2 | 3 | 2 | 4 | **25** |
| K10 Keep / 看守 | 2 | 3 | 3 | 3 | 2 | 4 | 1 | 2 | 4 | **24** |
| K1 自动化 / Automation | 4 | 2 | 3 | 2 | 1 | 1 | 3 | 4 | 3 | **23** |

Notes on the close calls:
- **Automation** is legible to the developer and to anyone who has met a phone's automations, but
  it scores lowest on emotion and distinctiveness. It names the mechanism, not the relationship:
  a Keep is Ducter *looking after* something with judgment, and "automation" says no one is looking.
  It also fails "done" (D511's goal met) and collides with macOS's Automation permission on the same
  screen family.
- **Helper** wins on scale and zh/en cleanliness (帮手 ↔ helper is exact, both count naturally), and
  costs no new concept: the word is already on screen for the PR babysitter. It loses on repo fit
  (`helpers/` = utility code) and on the "separate being" reading.
- **Looking after** keeps its fidelity for the babysitter but has no noun, so it cannot name one item
  or a directory, and its zh and en say different things.

### 1.5 Comprehension test (INFERRED)

**Raters.** Simulated personas, as stated at the top: **H** a heavy multi-agent developer (runs
Claude Code and Codex in many terminals, reads repos all day); **C** a consumer personal-AI user
(chat assistants on the phone, never opened a terminal); **F** a fresh user who has never heard of
a subagent. Each read was made blind (only the stimulus, no definition), then scored against the
intended meaning (§1.1): **2** = ongoing and acting, plus at least one of event wake, goal or
judgment; **1** = ongoing but only mechanical, only on a clock, or only watching; **0** = the wrong
kind of thing (one-shot, code, a being to talk to).

**Stimuli.**
- **S1** (zh, the partner in the conversation): 「你的「每日研究」{zh}今天找到了 2 篇，放在早上的消息里了。」
  For Looking after, the current design's own sentence: 「我在照看的「每日研究」今天找到了 2 篇…」.
- **S2** (en, the Tasks section): the heading **{Plural}** over three rows, *PR babysitter · 3 PRs ·
  next look 14:10*, *Fare to Tokyo · Done: booked*, *Weekly review · Paused*. The rows carry no
  "daily", so the word has to say "keeps going" by itself.
- **S3** (a repo tree, H only):
  ```
  .github/workflows/ci.yml
  .claude/agents/reviewer.md
  .ducter/{dir}/pr-babysitter.md
  ```

Six candidates were tested: the top of the rubric, the current name and the lead's lean.

| Candidate | H: S1 · S2 · S3 | C: S1 · S2 | F: S1 · S2 | **Total /14** | Gist of the blind reads; the wrong idea named |
|---|---|---|---|---|---|
| 长期任务 / Standing task | 2 · 2 · 2 | 2 · 1 | 2 · 1 | **12** | "a task that keeps running and re-runs" (all). C, F on en "standing": "tasks I keep? pinned?" H: "one long session holding sub-tasks?" |
| 帮手 / Helper | 2 · 2 · 1 | 2 · 1 | 2 · 1 | **11** | "a little helper that does X for me" (all, S1). C, F on S2: "are these other AIs? do I talk to them instead of my partner?" H on S3: "helper scripts, or an agent definition I call; I wouldn't guess it wakes itself" |
| 看守中 / Looking after | 1 · 2 · 1 | 2 · 2 | 1 · 2 | **11** | S2 "things it's babysitting until settled" (all). S1 H: "odd for a digest"; F: "takes care of… research?". S3 `keeps/`: "kept or pinned prompts?" |
| 跟进 / Follow-up | 1 · 2 · 1 | 1 · 1 | 1 · 1 | **8** | "things being chased until resolved" (H). C, F: "my own follow-ups, things *I* should do". S3: "follow-up notes" |
| 自动化 / Automation | 1 · 1 · 1 | 1 · 1 | 1 · 1 | **7** | "a trigger that runs steps" (all). H on S2: "automations don't finish; why is one 'Done: booked'?" S3: "Ducter's copy of a workflow file, deterministic steps" |
| 例行 / Routine | 1 · 1 · 1 | 1 · 1 | 1 · 1 | **7** | "a scheduled job" (all). S2: "why does a routine have a goal or finish?" zh 例行: "例行检查, a regular check" |

**What the test says** (with the caveat above):
- No candidate reads as one-shot or as code everywhere: the field is close at the top (12, 11, 11),
  as research/221's haiku raters also found for its six names (37–40 of 60).
- **Automation and Routine fail the same way:** both read as mechanical and clock-bound, and neither
  survives a row that says *Done: booked*. That is the evidence against the lead's lean: the word
  hides the half of the Keep (judgment, a goal, an end) that makes it more than a scheduler.
- **Helper's one real failure is "another AI to talk to"** (C and F on S2), plus the repo reading.
  **Standing task's** is the en word "standing" for non-developers, and the task-inside-a-task
  structure H names.
- S1's 「每日研究」 carried "daily" for every candidate. The title confounds the word, which is why S2
  has no such title.

### 1.6 Recommendation for the Keep

**Winner: 帮手 / Helper** (plural *helpers*, directory `.ducter/helpers/`). Rubric 35/45 (first),
test 11/14 (joint second, one behind Standing task).

- **Why.** It is the only candidate that is a countable noun in both languages with an exact
  translation, reads warmly with no concept to learn, and fits all four examples in one sentence
  ("your research helper", "your PR-babysitter helper", "a helper that keeps at it until the tests
  pass", "a scout helper"). It is **already on screen** for the most-used kind (the PR babysitter is
  made by 「开个帮手…」, Settings lists **你的帮手 / Your helpers**), so adopting it widens a word people
  have already met instead of teaching one. It reunites the docs' four words into one.
- **The strongest false implication it avoids:** *automation's* "a mechanical trigger with no judgment
  and no end". A helper helps: it is understood to decide, to ask when unsure, and to be done when
  the job is done. It also avoids 看守's guard and custody reading and the zh/en mismatch of the
  current pair.
- **What it must manage:** the "separate being" reading. The guard is structural, not a label: a
  helper never speaks in the conversation (the partner always reports for it: 「你的研究帮手今天找到
  了 2 篇」), the @ list keeps helpers and partners in separate groups, and the art stays an object
  (D511's lantern), not a second figure. If human raters still read helpers as partners, the
  runner-up takes over.
- **Runner-up: 长期任务 / Standing task** (rubric 30, test 12). Choose it if human raters confirm the
  "another AI" reading of Helper. Its costs: en "standing" is weak for consumers, and the Tasks
  board would hold tasks inside a task.
- **Not recommended: 自动化 / Automation.** It is legible but generic, cold and mechanical, cannot say
  "done", and collides with macOS's Automation permission in Ducter's own iMessage setup.

**What changes if adopted** (the change loop, after the author's call):
1. **Shown words.** The Tasks section, Past tasks' list and the @ group: **看守中 / Looking after** →
   **帮手 / Helpers**; ended **已结束 / Ended** stays. The page's head **{name} 看守中** → the helper's
   title with its life chip. The life chip 看守中 / On needs its own word (a proposal to check:
   **运行中 / On**); 已暂停 · 已完成 · 已结束 · 等你 · 本轮进行中 stay (D525). The partner's verb
   **照看 / look after** stays in its sentences (「好，开个帮手照看：…」). Lines like
   **{commit} 删掉了它的文件，看守停了** → **…，这个帮手停了**.
2. **i18n.** 看守中 appears in about 35 source files (66 lines) across the web, the Mac app and core.
   "Looking after" appears in about 28 files. Each client's zh check runs on the result.
3. **Docs.** `docs/waiting-and-routines.md` and `docs/settings.md` say one word, helper, where they
   now say routine, standing job, helper and Looking after. Glossary rows for Keep, helper and
   Routine are merged or renamed.
4. **The repo file (D829, shipped in 0.1.169).** Directory `.ducter/keeps/` → `.ducter/helpers/`,
   schema tag `ducter: keep/1` → `ducter: helper/1`, CLI `ducter keep export|adopt` →
   `ducter helper export|adopt`. Keep reading the old directory, tag and command as aliases, since
   D829 shipped today and a team may already have a file.
5. **The internal type: do not rename `Keep`.** The Log stream `keep:<id>`, the protocol frames
   (`keep`, `keep_action`), `OnHand.keeps` and `core/src/keeps.ts` are builders' words. Renaming them
   buys nothing a person sees and costs a protocol migration. Two internal changes are owed. First,
   today's internal `helper` (the addressable kind, `core/src/helpers.ts`) is renamed to the Keep's
   `address`, so one word does not mean two things to builders. Second, the partner tools keep their
   names (`keep_make`, `keep_list`, `keep_change`), but their descriptions say what the person calls
   it (helper), so the model never says "Keep" to them. That is a description change, so **a fresh
   partner eval is owed (D175)**.

---

## 2. Object 2: the partner

### 2.1 What it is, in the user's terms

The one named AI the person talks to (default name Ducter, renamable), on every device and in their
chat apps. It hands work to tasks on AI agents, looks out for the person, reports back, stays quiet
unless it matters, and never sends, pays or calls without their OK. A person may make a second one,
for home or for another family member (D309, D486). The category word appears in fewer places than
the name: Settings › **伙伴 / Partner**, **伙伴们 / Your partners**, **再加一个伙伴 / Add a partner**,
**伙伴套件 / Partner kit**, the @ group **伙伴 / Partners**, `ducter partner`, `partner.json`, and the
site's lede ("你只跟一个伙伴说话 / You talk to one partner"). Everywhere else the name is used
(VERIFIED in the glossary).

**The intended meaning:** *one named AI you talk to, working with you as an equal, that hands work
off, looks out for you, and of which you can have a second for another part of life.* The
constraint is **partners, not hierarchy** (product-model §1), while it still reports to the person
and needs their Go for anything outward.

| Who | What they feel, and what the word must give |
|---|---|
| Heavy developer | "One thing I talk to instead of twelve terminals." The word must not sound like a chatbot or a toy |
| Consumer | "A personal AI like the ones I use, but mine." Warm and trustworthy, not servile or romantic |
| Fresh user | "Who am I talking to?" The word must say what it is at first sight, with no concept to learn |

### 2.2 Candidates

| # | Candidate (zh / en) | Kind |
|---|---|---|
| P1 | 伙伴 / Partner | Current |
| P2 | (its name only, no category word) | **No metaphor:** literal |
| P3 | 助手 / Assistant | The category's common word |
| P4 | 助理 / Aide (personal assistant) | Staff role |
| P5 | 队友 / Teammate | Peer, team |
| P6 | (no zh of its own) / Companion | Emotional peer |
| P7 | 幕僚长 / Chief of staff | Role that guards a principal's attention |
| P8 | 管家 / Steward | Household manager |
| P9 | 灵宠 / Familiar | Fantasy companion |
| P10 | 副手 / Deputy (Second) | Acts with your authority |
| P11 | 你的 AI / Your AI | Literal category |

Dropped: **Agent** (collides with AI agents, D88: the partner hands work *to* agents); **Copilot**
(bound to one vendor's product name in most readers' minds); **Butler, Concierge** (merged into
Steward: the same servant reading, stronger); **Friend / 朋友** (overclaims intimacy, and a friend
does not take on your errands); **Persona / 角色** (the internal word; a concept to learn, and 角色
reads as a game character); **搭档** is kept as a note under P1 (the zh alternative for "partner",
see below).

### 2.3 Mapping tables, with false implications

| Candidate | Maps well | False implications, zh | False implications, en | Glossary collisions |
|---|---|---|---|---|
| P1 伙伴 / Partner | Equal footing, works with you, warm; "Add a partner" for home or family reads naturally in zh | 小伙伴 can feel a little childish; 合作伙伴 is business (rarely triggered alone) | Business partner, co-owner, law-firm partner; romantic partner ("Your partners" with two can raise a smile); "our partners" = integration vendors | None (it is the glossary word). 搭档 would add "work pair, two people" and lose the home and life half |
| P2 Name only | Exact, personal, 惊喜 when it is yours | None for the name | None for the name | Settings, docs, the CLI and "add another one" still need a word, so in practice it is P1 with the name leading |
| P3 助手 / Assistant | Instantly legible; "it does things for me" | Servile; a chatbot; the phone's voice assistant | Servile, reactive (answers rather than looks out); generic; every AI product | None, but it erases distinctiveness and the "not hierarchy" rule |
| P4 助理 / Aide | Proactive staff work | 助理 = secretary, hierarchy | "Aide" is formal and rare; political aide | — |
| P5 队友 / Teammate | Peer, shared goal | Game 队友 (and the 猪队友 meme); work only, odd for home chores | Work only; a team of humans | "Team" already means the person's colleagues in D829's repos |
| P6 Companion | Warm presence | No zh of its own: 伴侣 = spouse, 陪伴 is a verb | AI-friend and companion apps: emotional relationship, not work | — |
| P7 幕僚长 / Chief of staff | Exact for "guards your attention, runs the work" | 幕僚长 is political and grand | Corporate hierarchy; the plural ("chiefs of staff") is absurd for a second one | — |
| P8 管家 / Steward | 管家 is very legible in zh, covers home life | Servant; the cliché 智能管家 (smart-home hubs) | Steward = flight attendant or estate manager; servant | — |
| P9 灵宠 / Familiar | Distinctive, a companion with powers; fits a character | Fantasy, a pet; childish | Concept to learn; occult | — |
| P10 副手 / Deputy | Acts on your behalf | Hierarchy (second in command) | Police; implies it may act with your authority unasked, against the D61 Go | — |
| P11 你的 AI / Your AI | Literal, matches "personal AI" | Generic; clashes with the AI agents it hands work to | "Add an AI" is already Settings' word for adding an AI agent account (D322) | **Collides** with **添一个 AI agent / Add an AI agent** and with D88's AI agents |

### 2.4 Rubric

1–5 each. Repo fit is not applied: the partner's file is `partner.json`, read only by the person or
their agent through the partner kit.

| Candidate | Legible | Fidelity | Scale (one · two · list) | States (thinking, away, asleep) | Emotion (north star, partners) | Distinct | zh/en clean | Feasible | **Total /40** |
|---|---|---|---|---|---|---|---|---|---|
| P1 伙伴 / Partner | 4 | 4 | 4 | 4 | 5 | 4 | 4 | 5 | **34** |
| P2 Name only | 3 | 5 | 2 | 4 | 5 | 5 | 5 | 2 | **31** |
| P3 助手 / Assistant | 5 | 3 | 5 | 4 | 2 | 1 | 5 | 2 | **27** |
| P5 队友 / Teammate | 4 | 3 | 4 | 4 | 3 | 3 | 4 | 2 | **27** |
| P4 助理 / Aide | 4 | 3 | 4 | 4 | 2 | 2 | 3 | 2 | **24** |
| P11 你的 AI / Your AI | 5 | 3 | 2 | 3 | 2 | 1 | 5 | 3 | **24** |
| P7 幕僚长 / Chief of staff | 3 | 4 | 2 | 3 | 2 | 4 | 2 | 2 | **22** |
| P10 副手 / Deputy | 3 | 3 | 3 | 3 | 2 | 3 | 3 | 2 | **22** |
| P6 Companion | 4 | 2 | 3 | 3 | 3 | 2 | 3 | 2 | **22** |
| P8 管家 / Steward | 3 | 3 | 3 | 3 | 2 | 2 | 2 | 2 | **20** |
| P9 灵宠 / Familiar | 1 | 3 | 3 | 3 | 3 | 5 | 1 | 2 | **21** |

### 2.5 Comprehension test (INFERRED)

The same three simulated raters and the same caveat. Scored against §2.1's intended meaning: 2 =
one AI you talk to, working with you, that hands work on and can be one of two; 1 = right kind of
thing with a wrong tint (servile, romantic, game, work only); 0 = cannot tell what it is.

**Stimuli.**
- **Q1** (zh, the site's lede): 「你只跟一个{zh}说话。活交给 Claude Code、Codex 这些 AI agent 去做，做完连同怎么验证的一起交回来。」
- **Q2** (en, Settings): **Your {plural}** with two rows, *Ducter* and *Mira*, and the button **Add a
  {word}**, help *One for work and one for home, say.*
- **Q3** (en, a line on the phone): *Mira, your {word}, found two flights that match your hotel.*

| Candidate | H: Q1 · Q2 · Q3 | C: Q1 · Q2 · Q3 | F: Q1 · Q2 · Q3 | **Total /18** | Gist; the wrong idea named |
|---|---|---|---|---|---|
| 助手 / Assistant | 2 · 2 · 1 | 2 · 2 · 2 | 2 · 2 · 2 | **17** | Instantly "an AI assistant" (all). H: "a chatbot that answers; nothing says it looks out for me or runs my agents" |
| 伙伴 / Partner | 2 · 2 · 2 | 2 · 1 · 1 | 2 · 1 · 1 | **14** | zh: "an AI buddy that works with me" (all). en: C "business partners? oh, AI ones"; F "a second partner, like a spouse?" (a smile, then understood) |
| 队友 / Teammate | 2 · 2 · 2 | 1 · 1 · 1 | 1 · 1 · 1 | **12** | H: "an AI on my team". C, F: "for work; why would a teammate find my flights?"; zh 队友 reads as a game |
| Name only | 2 · 1 · 2 | 1 · 1 · 2 | 1 · 0 · 2 | **12** | Q3 natural for all. Q1 「你只跟 Ducter 说话」: F "is Ducter the app?". Q2 with no word: F "add another *what*?" |
| 幕僚长 / Chief of staff | 2 · 1 · 2 | 1 · 0 · 1 | 0 · 0 · 0 | **7** | H loves it as a metaphor; C and F cannot place it; the plural is absurd |

**What the test says.** **Assistant is the most legible** (17): nobody has to think. Partner is
second (14), and all of its losses are in English (the business and romantic tints) at first sight,
which pass once the name and the figure are beside it. zh 伙伴 scored full marks with every rater.
The name alone works in a sentence but cannot head a Settings pane or a button, which is why it
cannot be the category word.

### 2.6 Recommendation for the partner

**Winner: keep 伙伴 / Partner.** Rubric 34/40 (first), test 14/18 (second).

- **Why.** The only word that holds "works with you as an equal" in both languages, carries warmth
  (放心, 惊喜) without servility, and scales to a second one for home ("Add a partner") in zh without
  strain. It is the word of the product's original intent (`motivation.md`: "a reliable partner who
  reports to you"). It costs nothing.
- **The strongest false implication it avoids:** *assistant's* servile, reactive chatbot, a thing that
  waits to be asked. Ducter's partner looks out for the person and decides when to stay quiet, which
  "assistant" does not say, and "assistant" breaks the partners-not-hierarchy rule outright.
- **What it must manage:** the English tints (business, romantic) on first sight of the plural. The
  remedy is to keep doing what the glossary already does, with no rename: the name leads every
  sentence, the category word appears only where no name fits (Settings, Add, docs), and the plural
  **Your partners** shows only with two or more (D500 already orders it that way).
- **Runner-up: the name alone, with 伙伴 / Partner kept only as the Settings and docs word.** That is
  largely today's practice. A full switch to "no category word" fails the Add and Settings cases.
- **Not recommended: 助手 / Assistant.** It was the most legible in the test, but it trades the
  product's distinctiveness and its principle for that legibility. The rename would also touch
  positioning, the site, the README, `ducter partner`, `partner.json`, `packages/partner` and about
  1,900 source files that say `partner`.
- **Internal type:** unchanged (`persona` internally, `partner` in the CLI, the kit and the package).

---

## 3. Should the directory and the UI word be the same?

**Yes: the directory is the English plural of the shown noun, and never a third word.**

- **What the developer needs:** a directory that says what the file does to a teammate who has
  never used Ducter, beside `.github/workflows/` and `.claude/agents/`, and that matches what the
  Keep's page shows (**规则写在 / Rules live in** {repo} · {path}) and what the partner says when
  asked to adopt it. Two words for one thing means one mapping to learn and one more search term.
  `grep -r helpers` should find the docs, the page and the file.
- **What the consumer sees:** never the directory. So the directory only has to not mislead
  developers. It can take a word that is fine for developers and the person never pays for it.
- **The weighing.** The constraint runs one way. The shown word must work for all three people, and
  the directory must also work for the developer. A word that clears both (a countable noun with a
  clean plural) should serve both. The directory may differ only when the shown word cannot be a
  directory, as today: 看守中 / Looking after is a state, not a noun, so D829 had to coin `keeps`.
  That mismatch is itself evidence against keeping a state as the object's name.
- **With the winner:** `.ducter/helpers/pr-babysitter.md`, shown as **帮手 / Helper**. Its one repo
  weakness (`helpers/` as utility code) is answered inside the file: the first line names it
  (`ducter: helper/1`), and a comment line under it can say that Ducter reads the file and runs it on its own.

---

## 4. The human test that is owed

Before either name ships, the same stimuli go to people: five per persona (developers who run
several agents, consumers of a phone AI assistant, people who have never used an agent), zh and en
natives separately, blind first, then the intended meaning and a 1–5 fit. For the Keep, the
decisive question is Helper's: **"Is a helper someone you talk to?"** If two of five consumers or
fresh users say yes, Standing task takes its place. For the partner, the decisive question is
whether English-only readers stop at "business or romantic partner" when they see the plural.

---

## Implications for Ducter

1. **The Keep needs a noun, and the current pair is not a clean translation.** 看守中 (guard,
   custody) and Looking after (care) say different things, and a state cannot name one item or a
   directory. The docs use four words for the one object today.
2. **Recommend 帮手 / Helper** (directory `.ducter/helpers/`, schema `helper/1`, CLI `ducter helper`,
   with the D829 names read as aliases). It is already on screen for the PR babysitter, it counts and
   translates exactly, and it avoids automation's "mechanical, no judgment, no end". The internal
   `Keep` stays; today's internal `helper` becomes the Keep's `address`; the partner tools'
   descriptions change, so a D175 eval is owed. Runner-up: 长期任务 / Standing task.
3. **Do not adopt 自动化 / Automation.** It is legible, but it is the lowest on emotion and
   distinctiveness, cannot say "done", and collides with macOS's Automation permission in Ducter's
   own iMessage setup.
4. **Keep 伙伴 / Partner.** Assistant reads fastest but breaks partners-not-hierarchy and erases what
   is different about Ducter. The English plural's tints are handled by letting the name lead, as
   the glossary already does.
5. **One word for the screen, the docs and the directory.** The directory is the English plural of the
   shown noun.
6. **All rater evidence here is INFERRED** (simulated personas, no API key, the author's sign-in not
   used). Human raters are owed per §4 before the change loop records a decision.

## Summary

The Keep: of ten candidates, **帮手 / Helper** leads the rubric (35/45, ahead of Standing task and
Follow-up at 30, the current Looking after at 28, Automation at 23) and ties second in a simulated
comprehension test (11/14; Standing task 12, Looking after 11, Automation and Routine 7). It is a
countable noun with an exact zh/en pair, already on screen for the PR babysitter, and does not imply
automation's mechanical trigger with no judgment and no end. Its risk is the reading "another AI to
talk to", which the human test must check. The partner: **keep 伙伴 / Partner** (34/40; test 14/18,
behind Assistant's 17). Assistant is the most legible but servile and generic. The directory and the
shown word should be one word. The raters were simulated personas, so the test is INFERRED and
human raters are owed.
