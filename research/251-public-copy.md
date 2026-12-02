# 251: The public words: what regressed in the README and on ducter.ai, and the fix

2026-11-29. Research and writing only: nothing in `README.md`, `apps/site` or `docs/` is changed by
this report. Read on `main` at `3d3394779` (0.1.105) in the worktree `cc-readme`.

**The author's complaint (2026-11-29):** the README and the website have regressed badly. Their words
have drifted from Ducter's core value and advantages. The README lost its whole-product screenshot and
its visual "What it can reach" cards. Its docs links point at Markdown files in the repository instead
of the website's docs.

**Sources read:** `motivation.md` (twice), `design/positioning.md` (D414, D558), `design/principles.md`,
`design/site.md`, `design/product-model.md` (glossary rows for Tasks), `README.md` now and at
`d00e237da` (2026-11-09), `68149c93b` (D558, 2026-11-25) and `fb4f3cf94^`/`fb4f3cf94` (D641,
2026-11-27), `apps/site/src/pages/index.astro` and `src/lib/{agents,docs}.ts`, the site diffs of
`6fc27e540` (D629), `1d5a83808` (0.1.97), `506904b57` (D637) and `c80127ec5` (D639), `docs/README.md`
and the docs pages each claim leans on. The live site was not fetched; what it shows is read from
the source that builds it (DOCUMENTED, not VERIFIED in a browser).

Tags: **VERIFIED** = read in the tree or git history at the commit named; **DOCUMENTED** = stated by a
user doc or design note, not run here; **INFERRED** = my judgment.

---

## 1. The core value, in the author's words

### 1.1 What motivation.md says (VERIFIED, `motivation.md`)

Three reasons, and one sentence that holds them:

- Attention: *"My attention became the bottleneck … The next platform has to take over that
  orchestration and ask for my attention only when it is really needed."*
- Work and life in one: *"Personal AI already changed my days"* (the domain renewal and the flight
  that didn't match the hotel, found weeks apart in the inbox), and *"I want the same powers in my
  everyday workflow, for life and for work, … model-agnostic and vendor-neutral."*
- Nobody can take it away: the tool he relied on *"is going away"*.

The sentence the whole product hangs from: *"you are just talking to a reliable partner who reports
to you, and you can micro-manage whenever you need or want to."* And its look: *"soft, puffy, matte
clay … Friendly like a toy, never childish, and quiet enough to live with all day."*

### 1.2 What positioning.md says (VERIFIED, `design/positioning.md`, D414 and D558)

- **Promise:** *Hand it ten things. Hear back only what needs you.*
- **Line:** *A personal AI for builders. It runs your AI agents on your own computers or servers, and
  you hear only what matters.*
- **Three parts:** a personal AI (one partner, one conversation, every device, looks out for you,
  remembers you, never pays or sends without your OK); AI agents for builders (as many tasks as the
  work needs, silence means success, a question comes with a default, finished work comes with how it
  was checked, any task fully open); on your own computers or servers (open source, nothing to sign
  up for).
- **Rules:** never "orchestrator", "swarm", "subagent", "harness" on a page a visitor reads; no
  reference product's name; "Elegant is shown, never claimed"; only what is built.

### 1.3 The anchor statement (INFERRED, built from 1.1 and 1.2)

> **Ducter is one partner you hand everything to: what you build and the rest of your day. It runs
> the AI agents you already pay for, on computers you own. While the work goes well it stays quiet.
> When something needs you, it brings the decision with its answer ready and its proof attached. Any
> task opens to you whenever you want it.**

Every public sentence should either say part of this or prove part of it. The promise ("Hand it ten
things. Hear back only what needs you.") is this statement in eight words, and it stays the headline.

### 1.4 The advantages, checked against what is built

No single item below is unheard of. Other tools already offer quiet agents, personal assistants or
self-hosting (INFERRED; the reference products are named in research/170 and private research, 2026-11-27, never on a
public page). **The claim is the combination**, and each part is built today:

| # | Advantage (what only Ducter puts together) | Built today? | Evidence |
|---|---|---|---|
| A1 | **Your attention is the product.** Silence means success. Every task waiting on you sits in one **Needs you** list, and each question comes with the answer it would take (**Go** on all of them at once). An answer that can be undone goes ahead by itself after about 30 minutes. Quiet hours are 23:00–08:00. Finished work comes with **How I know**. | Yes | DOCUMENTED: `docs/on-hand.md`, `docs/phone.md:134–139`, `docs/getting-started.md:211`; the hero composition shows "If you don't answer, in 23 min I'll go with Rebase. It can be undone." (VERIFIED, the image) |
| A2 | **One partner for the work and the rest of your day.** The same partner that runs coding tasks reads mail and calendar (a morning note), books and buys up to the checkout, and phones a shop after you say **Call**. It is one conversation on the Mac, the phone, iMessage, WeChat, Telegram, Slack and Feishu / Lark. | Yes | DOCUMENTED: `docs/accounts.md`, `docs/buying-and-booking.md`, `docs/calls.md` (through Tuwa), `docs/chat-apps.md`, `docs/imessage.md` |
| A3 | **Full control whenever you want it.** Any task opens to every step, its changes and its browser. You can steer it in your own words, move it to another agent mid-way, or start a new task from any step. | Yes | DOCUMENTED: `docs/concepts.md:36`, `docs/past-tasks.md:96–99`, `docs/at-and-slash.md:45` |
| A4 | **Your agents, your plans, your computers.** Claude Code, Codex, pi and DeepSeek Harness (and more for tasks) run under the person's own sign-in. There is no Ducter account, no hosted workspace and nothing to pay. It runs on a Mac, a Linux server, and other computers you add. Apache 2.0, so nobody can wind it down. | Yes (one hosted piece: the iPhone push relay) | VERIFIED: `apps/site/src/lib/agents.ts`; DOCUMENTED: `docs/faq.md#which-ai-agents-does-it-work-with`, `docs/add-a-computer.md`, `docs/privacy-and-safety.md` |
| A5 | **One memory and one identity, whichever model is thinking.** The partner's name, what it knows and how you like things are your data, not the model's (principle 17). With Nowledge Mem, what you decide in one AI tool is known in the others. | Yes (Mem optional) | VERIFIED: `design/principles.md` §17; DOCUMENTED: `docs/privacy-and-safety.md#memory-with-nowledge-mem`, `docs/settings.md` |
| A6 | **A character you are glad to live with.** The clay partner has faces for idle, working, needs-you, done and napping, and the app is drawn as clay islands and objects. This is the emotional value (D36's 赏心悦目) and the visual identity. Per positioning's rule it is *shown*, never claimed. | Yes | VERIFIED: `apps/site/public/art/ducter_{idle,working,needsyou,done,napping}-*.webp` and 30+ clay objects |

Left out on purpose: **Nowledge Bridge** ("the agents you open yourself can hand it work"). It is on
by default (D557), but its live trial against Mem is still an open item in AGENTS.md's Build state.
The site's reach card and D558's README both claim it; a gate that says "only what is built and
checked" should hold it back until that trial passes (INFERRED).

---

## 2. Audit

Each part is marked **CORE** (it says the anchor), **FEATURE** (a true fact that supports it),
**DILUTES** (a roster, a spec, a hedge, a repeat, or a claim any agent tool could make) or **WRONG**
(stale or inaccurate today).

### 2.1 README.md today (VERIFIED, `main` at `3d3394779`)

| Section / sentence | Verdict | Why; which change introduced it |
|---|---|---|
| H1 + promise + Line + lede ("You talk to one partner … with how it was checked.") + "Free and open source." | CORE | D558; kept by D641. Good. |
| Badges and the four site links | FEATURE | Fine. |
| Picture: `apps/site/public/shots/many-{light,dark}.webp`, Tasks on a Mac with 18 tasks | DILUTES | **D641** replaced the whole-product hero (`.github/readme/hero.webp`: Mac conversation with the result, its proof and a question with a default, plus the same question on a phone) with a builder-only crop of the Tasks board. It drops the conversation (the product's front door), the phone, and the personal half. The alt text says "On hand", which people never see (glossary: **Tasks**, D80/D586). |
| "Early preview" note | FEATURE | Honest; keep, but shorter. |
| "Try it on a Mac … one line" + curl + Linux sentence | DILUTES (placement) | **D641**: install comes before anything a reader feels. The same command appears again 20 lines down under *Install*. |
| **Why it's different** (three bullets) | DILUTES | **D641**. The bullets are "one partner, not a wall of sessions", "uses the agents you already pay for" and "runs where you do". The first is CORE but thin. The second and third are what any self-hosted agent manager says. Missing are the things only Ducter has: the attention design (A1: defaults, silence, How I know), the personal half (A2), memory and identity (A5), and the character (A6). "It doesn't sell you another model" is a defensive hedge. |
| **Install** (Mac, Linux + `ducter tailscale` / `ducter domain`, iPhone, Android, "With your AI agent", source) | FEATURE, too long here | **D641** moved the whole install walkthrough above the value. The ducter.ai/start page and `/docs/install` already carry it (site.md §/start). |
| **What runs where** (five-row platform table + remote-access paragraph) | DILUTES | A spec sheet: platforms, processors, Tailscale/Cloudflare paths. It is useful in `/docs/install` and `/download`, not in the README's top half. Came in with D558 ("Where you use it"), moved up by D641. |
| **The agents it drives** ("Can be your partner: …", "Take any task, but never the partner: …", "Only when you ask for them by name: …") | DILUTES (worst) | **D641** imported the site's three-tier roster (**D629** `6fc27e540`; then Cursor in `1d5a83808`, Dim in **D637** `506904b57`) as its own README section. Ten names in three tiers explain how Ducter sorts agents, not why a reader should care. The value ("signed in as you, on your plan, no second bill, move a task to another agent, your partner and memory stay") is gone. |
| **What it can reach** (six bullets with link text) | DILUTES | **D641** turned D558's twelve clay-art cards (a two-column `<table>` with `apps/site/public/art/*` objects) into six text bullets, merging pairs (browser + Mac apps; errands + calls; memory + small apps). This removed the last of the clay identity from the README: it now has **zero** clay art. |
| "Only what you turn on. Anything that sends, pays … waits for your **Go**." | CORE, but repeated | The same promise appears in *Why*, *What it can reach*, *How it goes*, *Under the hood* and *Privacy*: five times. |
| **How it goes** (three-row table) | CORE | D558 put it second, right after the hero. **D641** moved it to seventh, after Install, platforms, agents and reach. It is the clearest picture of A1 and A3 in the whole README. |
| "Any task is yours to open … every Monday at 9" | CORE + FEATURE | Good. |
| **Ducter is for you if** + **Before / With** | CORE | D558. Good, except "**On hand** shows every task" (WRONG word: people see **Tasks**). |
| **Under the hood** (one home, one task one copy, the agent does the work, every step is open) | DILUTES | **D641** rewrote D558's builder-credible list (a partner that can only read and decide, enforced; small windows on purpose; one registry of facts per agent checked by `ducter doctor`; budgets are tests; rehearsed updates) into four user-word bullets that repeat *Why* and *How it goes*. A builder on GitHub lost the one section that showed rigor. The site footer's **How it's built** links here (`#under-the-hood`), so the heading must stay. |
| Design-first sentence with links to `design/` | FEATURE | Fine for builders. |
| **Privacy and self-hosting** | CORE + FEATURE | Good content; the notification-relay paragraph is honest. Fourth and fifth repeat of the Go promise. |
| "Ducter is Apache 2.0 … nobody can wind it down for you (why it exists)" | CORE | Keep; it is the motivation's third reason in one line. |
| **Docs** (links to `docs/*.md`) | WRONG target | Every user-docs link (≈25 in the file) points at repo Markdown, which renders on GitHub without the site's sidebar, search order, Copy buttons or working cross-links. This has been true since the first README (`d00e237da`); D558 put the site links in the header but left the body alone, and **D641** multiplied the repo links (Install, phone, devices, add-a-computer, accounts, calls …). The site serves every `docs/x.md` at `https://ducter.ai/docs/x` (VERIFIED: `docHref` in `apps/site/src/lib/docs.ts`; every page in `docs/` has an `order`, so all are published). |
| **Contributing**, Mem licence offer, **License** | FEATURE | Fine. |

**Shape, in numbers (VERIFIED, by reading):** D558's README reached *How it goes* in its first screen
and showed 12 clay objects. Today's README reaches *How it goes* after about 120 lines, shows no clay,
names ten agents in three tiers, and says the "waits for your Go" promise five times.

### 2.2 The site's home page today (VERIFIED, `apps/site/src/pages/index.astro`)

The site regressed less than the README: D558's structure is intact. The drift is in specific cards.

| Section | Verdict | Note and source |
|---|---|---|
| `<title>` / meta description | FEATURE | The description lists "Claude Code, Codex, pi, DeepSeek Harness and more" (D629). It is acceptable for search but starts the roster; "Claude Code, Codex and more" says the same. |
| Hero h1, quiet line, lede, buttons, trust line | CORE | D558. Keep. |
| Hero picture: `hero` (the morning note + a finished errand) | DILUTES (mismatch) | The h1 and lede are builder-first, but the only picture is the personal half's conversation. The new Mac + phone composition (Tasks with 6 needs-you on the Mac, the mail finds on the phone) shows **both** halves and the attention design at once. |
| How it goes | CORE | Keep. |
| For what you build (`many` shot + three points) | CORE | Keep. |
| Ducter is for you if / Before–With | CORE; one WRONG word | "On hand shows every task" → people see **Tasks**. |
| For the rest of your day, "It looks out for you" | CORE; one WRONG fact | "Each morning it brings you **at most three things**". The default setting is **Whenever useful**: the first three in full, the rest under **A few more**, up to six (DOCUMENTED, `docs/accounts.md:138–141`). "At most three" is true only of **Up to 3 a day**. |
| On your computers (lede, Isles, stickers) | CORE + FEATURE | Keep. |
| Everything it can reach → **The AI agents you have** | DILUTES (worst on the site) | **D629** (`6fc27e540`) changed this card from "Claude Code, Codex, pi and DeepSeek Harness, signed in as you, on the plans you already pay for" plus one coin row into ten coins in two sized rows and a three-tier sentence. `1d5a83808` added Cursor and **D637** added Dim. The card now teaches a taxonomy ("can be your partner … take any task … only when you ask for them by name") and no longer says the value. |
| Reach → **Your chat apps** | DILUTES | "Feishu and Lark are direct messages only" (D629). **D639** removed that fact from the chat strip precisely because `/docs/chat-apps` says it, but left it in this card. |
| Reach → **One memory, and your other agents** | Unverified claim | "the agents you open yourself can hand it work" is Bridge, whose live trial is still open (AGENTS.md Build state). |
| Reach → the other nine cards | CORE/FEATURE | Accurate today (DOCUMENTED in the linked docs). Share is now iPhone and Android (`docs/pictures.md:37`). |
| It only asks when it matters | CORE | Keep. |
| Reach it from anywhere + chat strip (D639) | FEATURE | Good. |
| It remembers you | CORE (A5) | Keep. |
| Nothing goes out without your OK | CORE | Keep. |
| Open source, and yours ("No lock-in" card) | CORE | This card already says the agents' *value* well ("Change your mind any time; your partner and its memory come along"). The reach card should say it the same way. |
| FAQ, final, film | FEATURE | Keep. |

### 2.3 The five biggest regressions

1. **The whole-product hero is gone from the README** (D641, `fb4f3cf94`). The image that showed the
   conversation, a result with its proof, a question with a default, and the same question on a
   phone became a crop of the Tasks board. `.github/readme/` was deleted. The README no longer shows
   what talking to Ducter is like, or that it is on your phone.
2. **The clay identity left the README** (D641). Twelve clay-art cards became six text bullets, and
   the README now has no clay object, no character and no face. A6, the one advantage that is pure
   look and feel, is invisible on GitHub.
3. **The agents card became a roster, and the roster became a README section** (D629 → 0.1.97 →
   D637 on the site; D641 copied it into the README as *The agents it drives*). Ten names in three
   tiers replace the value: your own sign-in, your plan, no second bill, move any task, the partner and
   its memory stay.
4. **The order flipped from feeling to specs** (D641). *How it goes*, the clearest picture of A1 and
   A3, dropped from second to seventh, behind a duplicated install, a platform table, the agent tiers
   and the reach list. *Why it's different* was added in its place, in words any self-hosted agent
   tool could use, and it leaves out the attention design, the personal half, memory and the
   character.
5. **The docs links point at the repository, not the docs site** (since the first README; multiplied
   by D641 to ≈25 links). A reader who clicks *Install* or *Phone calls* lands on raw GitHub Markdown
   instead of `ducter.ai/docs/...`. Nothing checks it: `scripts/check-links.ts` skips absolute URLs, so
   a correct site link would not be checked either.

Smaller ones: "On hand" in the README and the site's Before/With (glossary drift: people see
**Tasks**); "at most three things" on the site (inaccurate for the default setting); the Feishu
"direct messages only" fact D639 meant to remove; the Bridge claim ahead of its live trial; D641's
*Under the hood* losing the builder-credible facts; the Go promise said five times.

**Why it happened (INFERRED):** every change was local and correct on its own terms. D629 made the
agent groups truthful everywhere, D637 added Dim, D641 made the README "lead with what it is" and
removed stale images. But no rule asked whether a change kept the core value and the visual identity.
`positioning.md`'s "Rules for new copy" cover naming and truth, not proportion, order or look. The
D641 entry itself records the cut ("six linked things, not twelve cards") as a simplification, and
there was no gate to object.

---

## 3. Proposals

### 3.1 (a) A new README, in full

The pictures: `.github/readme/hero-light.webp` and `hero-dark.webp`, converted from the fresh Mac +
phone composition in the session scratchpad (`hero-light.png` 592 KB, `hero-dark.png` 558 KB, 2400 ×
1420). As WebP at q85 each should land well under 200 KB (INFERRED from the site's `many-*.webp` at
about 64 KB for a 1920-wide screen). That fits D75's rule for binaries a page loads, as the old
`.github/readme/hero.webp` (95 KB) did. The clay art is the site's own `apps/site/public/art/*.webp`, so
nothing new is committed for it.

Docs links map `docs/x.md` → `https://ducter.ai/docs/x` (and `docs/README.md` → `https://ducter.ai/docs`).
Anchors carry over unchanged: the site and GitHub slug headings the same way (every anchor used below
exists as a heading in `docs/`, VERIFIED by grep). Builder links (`design/`, `CONTRIBUTING.md`,
`SECURITY.md`, `motivation.md`, `CHANGELOG.md`, `LICENSE`) stay repo-relative: they are not on the site.

~~~markdown
<h1 align="center">Ducter</h1>

<p align="center">
  <b>Hand it ten things. Hear back only what needs you.</b>
</p>

<p align="center">
  A personal AI for builders, on your own computers or servers.<br>
  You talk to one partner. It hands the work to the AI agents you already pay for,<br>
  like Claude Code or Codex, and brings it back with how it was checked.<br>
  Free and open source.
</p>

<p align="center">
  <a href="https://github.com/wey-gu/ducter/actions/workflows/ci.yml"><img src="https://github.com/wey-gu/ducter/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-Apache--2.0-blue" alt="License: Apache-2.0"></a>
</p>

<p align="center">
  <a href="https://ducter.ai">ducter.ai</a>&emsp;
  <a href="https://ducter.ai/start">Get started</a>&emsp;
  <a href="https://ducter.ai/download">Download</a>&emsp;
  <a href="https://ducter.ai/docs">Docs</a>
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/readme/hero-dark.webp">
    <img src=".github/readme/hero-light.webp" width="100%" alt="Ducter on a Mac and a phone. On the Mac, Tasks: 18 tasks across hawdb, ducter, mem, Receipts and Other, and 6 things need you. The first asks whether to rebase before running the tests, with Rebase, Not now, Reply and Ask me later, and says it will go with Rebase in 23 minutes if you don't answer, since that can be undone. On the phone, 2 things need you from your mail: ducter.dev expires on Nov 16 and isn't renewed yet, with Open the renewal page; you land in Tokyo on Nov 21 but the hotel starts on the 22nd, with Find a place to stay.">
  </picture>
</p>

## How it goes

<table>
  <tr>
    <td width="33%" valign="top"><img src="apps/site/public/art/ducter_idle-160.webp" width="64" alt=""><br><b>1. You say it.</b><br><i>"Fix the flaky compaction test, and tell me when it's done."</i> Then three more things, one after another.</td>
    <td width="33%" valign="top"><img src="apps/site/public/art/ducter_working-160.webp" width="64" alt=""><br><b>2. It hands it off.</b><br>Each one becomes a task on an AI agent you already use, signed in as you, on your Mac or your server. A coding task gets its own branch. While they work, you hear nothing.</td>
    <td width="33%" valign="top"><img src="apps/site/public/art/ducter_done-160.webp" width="64" alt=""><br><b>3. You decide.</b><br><i>"Fixed: 50 of 50 runs pass, and so do the 412 workspace tests."</i> You read how it knows, and tap <b>Merge into main</b>. Nothing lands without you.</td>
  </tr>
</table>

When a task needs you, it asks one plain question with the answer it would take. Tap **Go**, or
reply in your own words, from your Mac or your phone. If that answer can be undone and you don't
reply, it goes ahead after half an hour; anything else waits for you. Any task opens to every step,
its changes and its browser, whenever you want to look.

## Why Ducter

- **Your attention is what it saves.** Ten tasks running means nothing for you to read until one
  of them needs you. Silence means it's going well. What needs you comes to the top with what it
  would do, and finished work comes with **How I know**: the runs, the tests, the changes.
- **One partner, for what you build and the rest of your day.** The same partner that runs your
  coding tasks reads your mail and calendar, books the table, and phones the clinic once you say
  **Call**. It is one conversation on your Mac, your phone, iMessage, WeChat, Telegram, Slack or
  Feishu / Lark, and it comes to you rather than waiting to be checked on.
- **Quiet, never a black box.** Open any task to see every step. Steer it in your own words, move it
  to another AI agent mid-way, or start a new task from any step it took.
- **Your agents, your plans, your computers.** It works through the AI agents you already pay for,
  each signed in as you, on your Mac or a server you own. There is no Ducter account, no hosted
  workspace and nothing to pay us. It's open source, so nobody can wind it down for you
  ([why it exists](motivation.md)).
- **It remembers you, whichever model is thinking.** Its name, what it knows about you and how you
  like things are yours, not one model's. With [Nowledge Mem](https://mem.nowledge.co), what you
  decide in one AI tool is known in the others too.

## What it can reach

Only what you turn on. Anything that sends, pays, calls or can't be taken back waits for your **Go**.

<table>
  <tr>
    <td width="50%"><img src="apps/site/public/art/server_awake-240.webp" width="44" align="left" alt=""><b>Your computers and servers.</b> It lives on your Mac or a Linux server you own. Add a NAS, a cloud machine or another Mac with one line (<a href="https://ducter.ai/docs/add-a-computer">Add a computer</a>).</td>
    <td width="50%"><img src="apps/site/public/art/coin_claude_code-96.webp" width="44" align="left" alt=""><b>The AI agents you already pay for.</b> Claude Code, Codex and the others you use, each signed in as you. No second bill; move any task to another agent, and your partner comes along (<a href="https://ducter.ai/docs/faq#which-ai-agents-does-it-work-with">Which agents</a>).</td>
  </tr>
  <tr>
    <td><img src="apps/site/public/art/ab_web-160.webp" width="44" align="left" alt=""><b>A real browser.</b> Its own Chrome window, apart from yours. Watch it from your phone, and take a turn when a page needs you (<a href="https://ducter.ai/docs/devices#browsing-the-web">Browsing the web</a>).</td>
    <td><img src="apps/site/public/art/ab_computer-160.webp" width="44" align="left" alt=""><b>Your Mac's apps.</b> It exports the Keynote deck or answers the mail in your Mac's own apps, with <b>Stop</b> in reach (<a href="https://ducter.ai/docs/devices#tasks-in-your-macs-apps">Use the computer</a>).</td>
  </tr>
  <tr>
    <td><img src="apps/site/public/art/ab_phone-160.webp" width="44" align="left" alt=""><b>A phone of its own, or yours.</b> An Android phone that runs on your Mac, or your own Android phone, borrowed for a while (<a href="https://ducter.ai/docs/devices#ducters-phone">Use a phone</a>).</td>
    <td><img src="apps/site/public/art/ab_call-160.webp" width="44" align="left" alt=""><b>Phone calls.</b> It rings a restaurant, a clinic or a shop for you, only after you tap <b>Call</b> (<a href="https://ducter.ai/docs/calls">Phone calls</a>).</td>
  </tr>
  <tr>
    <td><img src="apps/site/public/art/wait_mail-128.webp" width="44" align="left" alt=""><b>Your mail and calendar.</b> Say yes once, and a morning note brings only what needs you, each with a next step (<a href="https://ducter.ai/docs/accounts">Accounts</a>).</td>
    <td><img src="apps/site/public/art/set_chats-128.webp" width="44" align="left" alt=""><b>Your chat apps.</b> The same conversation in iMessage, WeChat, Telegram, Slack or Feishu / Lark (<a href="https://ducter.ai/docs/chat-apps">Chat apps</a>).</td>
  </tr>
  <tr>
    <td><img src="apps/site/public/art/set_autofill-128.webp" width="44" align="left" alt=""><b>Errands, to the checkout.</b> It books and buys with your saved sign-ins and cards, filled in without being seen. Paying is your own tap (<a href="https://ducter.ai/docs/buying-and-booking">Buying and booking</a>).</td>
    <td><img src="apps/site/public/art/nowledge_mem-128.webp" width="44" align="left" alt=""><b>One memory for all your AIs.</b> With <a href="https://mem.nowledge.co">Nowledge Mem</a>, what you told one AI tool, the others know too, and you can see every line (<a href="https://ducter.ai/docs/privacy-and-safety#memory-with-nowledge-mem">Memory</a>).</td>
  </tr>
  <tr>
    <td><img src="apps/site/public/art/tablet-128.webp" width="44" align="left" alt=""><b>Small apps, from one sentence.</b> A trip expense tracker or a habit tracker, on every device, changed by asking (<a href="https://ducter.ai/docs/apps">Your own small apps</a>).</td>
    <td><img src="apps/site/public/art/phone-240.webp" width="44" align="left" alt=""><b>Share from your phone.</b> A page, a photo or a PDF, from any app's Share, on iPhone and Android (<a href="https://ducter.ai/docs/pictures#share-from-another-app">Share</a>).</td>
  </tr>
</table>

## Get it

> **Early preview.** It runs today on a Mac and on a Linux server; the iPhone app is in public beta.
> Expect rough edges ([what's new](https://ducter.ai/changelog)).

On a Mac with Apple silicon, this installs the signed app and the `ducter` command, and opens it:

```sh
curl -fsSL https://ducter.ai/install.sh | sh
```

On a Linux server that stays on, add `-s -- --service`. Your Mac can then sleep while it keeps
working. Your iPhone ([TestFlight](https://testflight.apple.com/join/Z4GvWt7t)), Android phone or any
browser connects with a one-time code. Or paste one sentence into Claude Code or Codex and let it set
Ducter up for you. [Get started](https://ducter.ai/start) asks where Ducter should live and shows
just that path; [Install](https://ducter.ai/docs/install) has every way, including building from
source.

## Ducter is for you if

- You run several Claude Code or Codex sessions and lose track of which one is waiting on you.
- You want the work to carry on while your laptop sleeps, on a computer you own.
- You already pay for an AI plan, and want no second bill and no new account.
- You'd rather answer from your phone, or from the chat app you already use.
- You'd like the same partner to watch your mail and calendar, and flag the one thing that can't wait.
- You want to read every line of the software that holds your keys and your mail.

| Before | With Ducter |
|---|---|
| Ten terminal tabs, and no idea which one is waiting on you. | One conversation, and one list of every task. What needs you comes to the top with what it would do. |
| Your laptop closes, and the agent stops. | Ducter can live on a server you own, and keeps working while your Mac sleeps. |
| A question sits unanswered while you're away. | Every question comes with the answer it would take. **Go** is one tap, from your phone. |
| You explain your project again in every session. | Your partner remembers, and you can see what it knows. |
| "Done", with nothing to show for it. | Finished work comes with **How I know**: the tests that ran, the checks, the changes. |
| The one mail that matters hides in your inbox. | It reads the pile for you, and brings up that one with a next step. |

## Under the hood

For people who already run several agents at once, here is what makes them hold up as one partner:

- **One home.** Your conversation, tasks and settings live in `~/.ducter` on the computer you
  choose, in one local record. Your Mac, phone and chat apps are views on it, so nothing is lost
  when an agent's session ends or a window closes.
- **The partner reads and decides; tasks do.** Each task is the agent's own session, with its own
  sign-in, skills and settings, in its own copy of the project on a `ducter/…` branch. Your
  checkout changes only when you choose **Merge into main**.
- **Small windows on purpose.** Sessions stay well under their model's limit. A long conversation
  stays coherent through digests and recall, so the partner is still sharp next month.
- **Budgets are tests.** Prompt and tool sizes fail the build when they grow, and a change to the
  partner carries a fresh evaluation against a real model.

Ducter writes its design down before its code: the [principles](design/principles.md), the
[design notes](design/README.md), [build and run](design/build-and-run.md) and the
[roadmap](design/roadmap.md).

## Privacy

Ducter never merges, never works in your own checkout, never sees your passwords, and never pays,
sends or calls without your OK. In your Mac's apps it never opens a password manager, a bank or
System Settings. Your work reaches an AI provider only through your own agent's sign-in or key. A
server listens on itself only, and each phone or computer connects with a one-time code.

The one hosted piece is the iPhone app's notification relay: Apple accepts the app's notifications
only from its publisher. Each one is encrypted for your phone, so the relay and Apple see only
"Ducter needs you", when, and roughly how big. [Privacy and safety](https://ducter.ai/docs/privacy-and-safety)
has the whole story.

## Docs

[ducter.ai/docs](https://ducter.ai/docs), starting with
[Getting started](https://ducter.ai/docs/getting-started). Then [Tasks](https://ducter.ai/docs/on-hand),
[Waiting and routines](https://ducter.ai/docs/waiting-and-routines),
[Your devices](https://ducter.ai/docs/devices), [Your phone](https://ducter.ai/docs/phone),
[Questions people ask](https://ducter.ai/docs/faq) and
[When something goes wrong](https://ducter.ai/docs/troubleshooting).

## Contributing

[CONTRIBUTING.md](CONTRIBUTING.md) explains how Ducter is made, how to run it from source and what a
good pull request looks like. [SECURITY.md](SECURITY.md) says how to report a security issue.

Ducter is made by the people behind Nowledge Mem. Once a pull request of yours is merged, mention it
and we'll send you a free lifetime Nowledge Mem license ([details](CONTRIBUTING.md)).

## License

[Apache License 2.0](LICENSE)
~~~

**What changed, and why:**

| Change | Restores / fixes |
|---|---|
| Mac + phone `<picture>` hero, light and dark | Regression 1. One picture shows A1 (6 need you, a default with its countdown), A2 (the mail finds on the phone) and the character. |
| *How it goes* second, with the three character faces | Regressions 2 and 4. The felt promise comes before any spec, and the character is seen at once. |
| *Why Ducter*: five points, A1–A5 | Regression 4. Each point is something the combination makes true only of Ducter. The character (A6) is shown, not claimed. |
| *What it can reach*: twelve clay cards, facts corrected | Regression 2. The agents card speaks to value. The Feishu DM spec and the Bridge claim are out. "At most three" is now "only what needs you". Share is iPhone and Android. |
| *The agents it drives* removed | Regression 3. The tiers live at `/docs/faq#which-ai-agents-does-it-work-with`, one link from the card. |
| *Install* + *What runs where* folded into *Get it*, one command | Regression 4. One command, one sentence per other path, then `/start` and `/docs/install`. |
| Every user-docs link → `https://ducter.ai/docs/...` | Regression 5. |
| "On hand" → "Tasks" / "one list of every task" | Glossary (product-model rows 37–38: people only ever see 任务 / Tasks). |
| *Under the hood* gets D558's builder-credible facts back, in visitor words (no OAR, no harness, no Log) | D641's flattening. The footer's `#under-the-hood` anchor still resolves. |
| The Go promise is said twice (the reach header, Privacy), not five times | Repetition. |

Length: about 200 lines against 232 today, with the first screen ending on *How it goes*.

### 3.2 (b) The site's home page: a diff-ready list

All in `apps/site/src/pages/index.astro` unless noted. In order:

1. **Meta description** (line 26): `(Claude Code, Codex, pi, DeepSeek Harness and more)` →
   `(Claude Code, Codex and more)`. Keeps search terms and stops the roster at the door.
2. **Hero picture** (lines 136–140): swap `Shot name="hero"` for the Mac + phone composition, as a new
   shot `whole-{light,dark}.webp` in `public/shots/` (the current `hero-*` stays until it's replaced,
   per the og pipeline that reads `hero-light.webp`, site.md). Width 2400 × 1420 at 2x. The hero grid
   has to give it a wide figure, not the 1080 × 1350 portrait slot, so this is a layout change and goes
   through the UI bar (ducter-ui skill, shots at 320–1400). Alt as in the README. Figcaption: **"Six
   things need you across 18 tasks; on your phone, the two your mail turned up. Everything else is
   quiet."**
   *Alternative:* keep the portrait slot and the morning note, and put the composition at the top of
   *For what you build* in place of `many`. That is a cheaper change, but it keeps the mismatch between
   the builder h1 and the personal picture.
3. **Before / With** (line 87): `"One conversation. On hand shows every task, and what needs you comes
   to the top with what it would do."` → `"One conversation, and one list of every task. What needs you
   comes to the top with what it would do."` Also check the README's and `docs/`'s Before/With copies
   for "On hand".
4. **It looks out for you** (line 225): `Each morning it brings you <b>at most three things</b> that need
   you, each with a next step. On a quiet day, nothing.` → `Each morning it brings you <b>only what
   needs you</b>, each with a next step. On a quiet day, nothing.`
5. **Reach → the agents card** (line 100): replace the whole entry with
   ```ts
   { art: ["coin_claude_code", "coin_codex", "coin_pi", "coin_deepseek_harness"], title: "The AI agents you already pay for", text: "Claude Code, Codex and the others you use, each signed in as you, on your own plan or key. No second bill and no new account. Move any task to another agent mid-way; your partner and its memory stay.", href: "/docs/faq#which-ai-agents-does-it-work-with" },
   ```
   Drop `agentCoins: true` and the two-row coin layout (lines 277–285 fall back to the plain `coins`
   branch; the `.reach-art.agents` CSS and the `agentsTodayAnd / agentsTasksAnd / agentsByNameAnd /
   agentsSoonClause` imports become unused). `agents.ts` stays the one source for the FAQ, `/download`
   and `/llms.txt`, where the full list belongs.
6. **Reach → chat apps** (line 106): delete `Feishu and Lark are direct messages only. ` (finishing
   D639's own intent).
7. **Reach → memory** (line 107): title `"One memory, and your other agents"` → `"One memory for all your
   AIs"`; text → `"With Nowledge Mem, what you told one AI tool, the others know too, and you can see
   every line."`; href → `/docs/privacy-and-safety#memory-with-nowledge-mem`. Bridge comes back when its
   live trial passes.
8. **Reach list order**: put the agents card second, as now. No other card changes; their facts check
   out today (§2.2).
9. **`positioning.md` / `site.md`**: record the new README outline (§3.1) in positioning.md's "Where it
   is used" and site.md's README paragraph, and supersede D641's README outline.

No section is added or removed on the site. D558's structure is right; the drift is in the cards.

### 3.3 (c) The public words gate (proposed for AGENTS.md)

To sit after "The UI bar", as its own short section:

> ## The public words gate
>
> The README, the website and `docs/` are where people meet Ducter first. Every change to their words
> or pictures passes this before it merges; the lead reads the before and after of each changed
> section side by side.
>
> 1. **The core is still there.** The first screen says the promise (*Hand it ten things. Hear back
>    only what needs you.*) and shows one partner, the work and the rest of the day, on your own
>    computers. A change that cuts or buries one of the advantages in `design/positioning.md`
>    (attention, one partner for work and life, full control on demand, your agents/plans/computers,
>    one memory, the character) says why in its decision.
> 2. **Value before specs.** *How it goes* comes before install, and install comes before platform
>    tables. No roster on a first page: an agent list, a platform matrix or a settings table lives in
>    `docs/` and is linked once. A card says what a thing does for the person, never how Ducter sorts
>    it.
> 3. **Only what is built today.** Every claim is built and checked end to end (`design/scenarios.md`,
>    AGENTS.md's Build state); a number is the default a new person gets. Unbuilt is "coming soon" or
>    left out.
> 4. **Glossary words only.** Every user-facing word is in `design/product-model.md` (people see
>    **Tasks**, never On hand), with none of positioning.md's banned words and no reference product.
> 5. **Links go to the site.** In the README and on the site, a user doc is
>    `https://ducter.ai/docs/<page>`, never `docs/<page>.md`; builder material (`design/`,
>    CONTRIBUTING) stays in the repo. `bun scripts/check-links.ts` resolves each `ducter.ai/docs/...`
>    link and its `#anchor` against `docs/`.
> 6. **The look is kept.** The README's hero is the whole product (a Mac and a phone, light and dark),
>    and it keeps the clay art: the character in *How it goes*, the clay objects in *What it can reach*.
>    Pictures are real screens or the app's own art, retaken rather than dropped when they go stale.
> 7. **Said once.** The trust promise (Go before anything that sends, pays or calls) is said where it
>    belongs, at most twice on a page.

The gate's checks that code can run (INFERRED, small): `check-links.ts` learns to resolve
`https://ducter.ai/docs/<slug>(#frag)?` against `docs/<slug>.md` and its headings, and fails on a
`docs/*.md` link from `README.md`; a README test asserts the `<picture>` hero and at least one
`apps/site/public/art/` image, and that *How it goes* precedes *Get it*. The rest (proportion, value
over roster) is judgment, which is why the lead reads the before and after.

---

## Implications for Ducter

- The README needs one rewrite (§3.1), a pair of WebP heroes under `.github/readme/`, and a
  decision that supersedes D641's README outline. The site needs seven small copy edits and one
  hero layout change (§3.2). None needs a new object or word.
- `design/positioning.md`'s "Rules for new copy" should gain the gate's first, second and sixth items
  (the core is still there, value before specs, the look is kept). Its present rules guard truth and
  naming, and every regression here passed them.
- `scripts/check-links.ts` should check site-absolute docs links. Today a broken
  `ducter.ai/docs/...#anchor` would pass silently.
- Bridge's public claim waits for its live trial. When it passes, "and the agents you open yourself
  can hand it work" returns to the memory card.
- The hero composition is worth reusing for the og/social card and `/download`'s top. That is a
  separate decision; the D648 pipeline already renders at 2x.

## Summary

Ducter's core is one partner you hand everything to, on your own computers and with your own agents.
It stays quiet while the work goes well, brings decisions with their answer and proof, and opens any
task to you when you want it. The README drifted furthest. D641 cut the whole-product hero and the
twelve clay cards, added a generic *Why it's different*, moved *How it goes* from second to seventh,
and imported the site's agent roster as its own section. All user-docs links still point at repo
Markdown. The site kept D558's structure, but D629 → D637 turned its agents card into a ten-coin,
three-tier roster. Smaller drifts: "On hand" where people see Tasks, "at most three" against a
default of more, a Feishu spec D639 meant to remove, and a Bridge claim ahead of its trial. The fix is
a full README (given above), seven site edits and a public words gate for AGENTS.md that checks core
value, order, truth, glossary, site links and the clay look before any public copy merges.
