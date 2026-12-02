# 258: Nowledge Bridge and Nowledge Mem, how far from deep integration

The author's goal: deep integration with Nowledge Mem and Bridge, and a great experience of it. The
author's question on Bridge's newest step: "bridge setup asks to pick a space — 这个体验对么?" This
report walks what each of the three people in AGENTS.md meets today, end to end (setup, the first
time, daily use, failure). It measures that against "one memory everywhere" (every computer and
agent on one Mem, Bridge under it) and against Bridge's progress through nmem 0.10.126. It then
ranks the gaps and proposes six buildable items. It does not repeat research/254, which walked
the memory moments (Noted, Remembered, Fix, Working Memory) and rated them. Here those moments are
cited, and the new ground is the Bridge and "one place, one memory" seams.

Tags: **VERIFIED** = read in the code or design at `origin/main` `643eb7651` (2026-12-01), or seen
in `nmem` help output on this Mac. **DOCUMENTED** = stated in Ducter's design notes, decisions or
cited research, or in Mem's PRs or help, and not re-run here. **INFERRED** = reasoned, not seen.
Read-only: `nmem --version`, `nmem --help`, `nmem bridge --help` and its subcommands' `--help`,
`nmem --json m --help`, plus one `nmem --json m search` for the author's stated Bridge
preferences. No setup, connect, send, write or list command was run. `~/.nowledge-mem` and
`~/.ducter` were not touched. Closed-source Mem material (research/private/mem-0.10.126.md, the
unposted #284 reply draft) appears here only as concepts and commands.

## 0. What is there to integrate with (nmem 0.10.126, VERIFIED from help)

- The installed CLI is `nmem 0.10.126`, now a Rust binary ("Nowledge Mem CLI (Rust). Talks to the
  Mem REST backend."). It reaches the person's one Mem (Cloud, the app, or their own server)
  through `--api-url`/config.
- **Bridge.** `nmem bridge` has `setup`, `connections {connect,list,revoke}`, `contacts`,
  `contact-status`, `inbox [--wait ≤5 s | --watch | --progress]`, `open`, `send`, `reply`,
  `outbox`, `resume`, `inspect` and `follow`. It also has two surfaces Ducter does not use:
  `bridge session {status,prepare,find,send,inbox,reply,recover}`, which works with "a
  particular native Codex or Claude Code session", and `bridge notices {watch,subscribe,check,…}`,
  a local observer of approved subscriptions. Ducter only reads `notices status`
  (`packages/core/src/bridge-link.ts:1026`).
- **Setup's own promise.** `bridge setup`: "Passively inspect this connection; --enable explicitly
  reuses its Agent mailbox. **Never creates credentials or selects an identity or Space for
  you.**" `bridge --help`: "Setup may require an explicit Space or approved Context; **it never
  chooses one for you.**" So asking which Space is Mem's design, and Ducter inherits the choice.
- **Routing.** The top-level line still reads "Cloud Agent communication", but since
  nowledge-co/mem#11743 (in 0.10.126) the same verbs route to the configured backend by its
  `/capabilities.service` (DOCUMENTED, research/private/mem-0.10.126.md §2). Local leaves out
  `--wait/--watch`, `follow`, `contact-status`, read receipts and body-free replay. Local
  `send`/`reply` require `--request-id`.
- **A backend-neutral sibling.** `nmem mailbox {session, session-bootstrap, probe, send, inbox,
  show, command, …}`: "Explicit Local or Cloud mailbox operations. Never uses an ambient identity
  or Space." Issue #284 points at it. Ducter stays on `bridge`, which Mem's design note names as
  the routed path (DOCUMENTED).
- **Memory surfaces Ducter does not call:** `ask` (a grounded question across memories,
  conversations, artifacts and graph), `fs` (Nowledge FS), `resources` (only for `bridge open`
  references, `packages/partner/src/bridge.ts:1542`), `wiki`, `collab`, `schedules`, `skills`. The
  home's relay passes all of their data paths (`packages/core/src/mem-relay.ts:64`), so a task's
  own plugin can use them. VERIFIED (grep over `packages/*/src`).

## 1. The journey today, per person

### 1a. The heavy multi-agent developer (the author: Mac + hel, Claude Code, Codex, pi, Mem Cloud)

**Setup.** Mem is usually there already. At start, Ducter binds the persona to one Mem AI Identity
(`ducter`, adopted or enrolled, D141; `packages/core/src/mem-identity.ts`). The first words say
**你的 Nowledge Mem 我也接上了：你跟别的 AI 交代过的习惯，用得着的时候我会想起来。** and offer **你都记得我些什么？**
(D329). VERIFIED (decisions D141, D329). The name question is skipped because Mem holds the name
(`docs/getting-started.md:65`).

**Bridge, the first time.** Settings shows **和你的其他 agent 通信 / Talk with your other agents**
only to someone whose own agents' records changed in the last 14 days (D332). On the person's own
home (`~/.ducter` or the service's folder, D340), once Mem is signed in with exactly one personal
place, the home connects by itself (`packages/core/src/bridge-auto.ts`):
`bridge connections connect --space-id <personal> --agent-id ducter --context
ducter-on-<home>-<tag>`, then a passive `setup` to confirm the identity (D205, D324). The partner
then says once: **你的 {names} 现在能找到我了：它们交给我的事、要你定的事，都会来这里。不想要的话，在 {pane} 里关掉。**
(`bridge-auto.ts:108`). Nothing to tap. VERIFIED. Bridge has been on by default since the live
trial passed on 2026-11-25 (D557: S1 6/6, S2 5/5, S3 3/3, X1 3/3). DOCUMENTED.

**Daily use.** Their Claude Code hands work over (**<agent> 发来请求：「<gist>」**, then the partner's own
Go/Hold). The result goes back by code. The partner asks an agent on a card (**发给 <X>？「<gist>」 ·
发送**). Silence is followed up after 2 h. Contact tests are answered by code (D418). A teammate's
agent gets one **答应 / 不理** card the first time (D334). The home reads every Space the identity is
in through Mem's one identity inbox (`wide`, nmem ≥ 0.10.121, D400), and each reply goes back to
the message's own Space. The pane shows the switch, **这周来往了 3 次**, 最近 and 试试看 (D459).
VERIFIED in design, built and live-checked on Cloud (D557).

**Failure.** Each Mem state is one row with one action, the same on Overview, Memory and Agent
messaging (D646 table, `apps/web/src/mem-view.ts`, Mac `views/memory.go`). Examples: **Nowledge Mem 的登录失效了 ·
登录**, **{home} 现在连不上 Nowledge Mem · 再看一次**, **这台电脑上的 nmem 要更新 · 更新** (Local, D730),
and Mem's refusals in the person's words with the code behind **详情** (D669). Two homes reading one
mailbox → **只留这台** (D324); another home holds it → **改由这台收**. VERIFIED (design).

**Where it falls short for them.**
- The author's own homes are not proven clean. The 2026-11-13 Mac connection that splits hel's
  mail is still an open todo ("D324 on the author's homes", unchecked). So are the D334/D400 live
  reads on hel. DOCUMENTED (`design/todo.md` "Nowledge Bridge"). Not re-checked here: listing
  connections was out of this pass's read-only scope.
- **"That terminal" is a generic mailbox, not a session.** S2 ("问问我终端里那个 Claude") reaches a
  Claude Code identity's mailbox. Mem now lets a named native window opt in to discovery
  (`bridge session prepare --name N --discover-from authorized-spaces`, #11562; `contacts` returns
  `native_directory`). Ducter reads only role contacts (DOCUMENTED, private 0.10.126 §3).
- Mem also notifies the person about the partner's mail, so one message can arrive twice (D400's
  quiet line says so; the per-connection off switch is owed to Mem). DOCUMENTED.

### 1b. The consumer who wants one memory across tools (Mem app or Cloud; Claude Code or Codex maybe installed, rarely opened)

**Setup.** Mem is optional and never pitched. "Ducter never asks you to get Nowledge Mem; it is
mentioned in one place, Settings › Memory" (`docs/privacy-and-safety.md:148`; D169, D257;
onboarding's `TestOnboardNoMemLineInTheEmptyConversation`, `design/onboarding.md:410`). VERIFIED.
Settings › 记忆 before Mem: **让 {name} 记住你**, then two steps. **装上 Nowledge Mem** runs Mem's
own route: pipx, uv, then pip under an unmarked Python (D225/D229). **登录你的 Nowledge Mem** is a
link field. The person makes the link in Mem (Settings › Connectors › Any AI agent), copies it and
pastes it, and `nmem connect --skip-tools <link>` redeems it (D225, D370). VERIFIED (design).

**The first time.** The first words' Mem line (D329). **What I know about you** (D321), and
**你别的 AI 记下的** by each tool's own name and mark. D554: if they have Claude Code without Mem's
plugin, the Mem head stays well, with one quiet row **{agents} 还没接上 Nowledge Mem · 接上**. VERIFIED.

**Daily use.** 记下了 / 想起了 lines, with 改 and 忘掉 on the card (D304, D708, D710). These lines also
show in every chat app and in `ducter talk` (D709). Tasks run with the person's Mem plugin as the
persona, and on other computers through the home's `/mem` relay (D168, D393). Rated in
research/254 §3–§8.

**Failure.** **Nowledge Mem 没开着 · 打开 Nowledge Mem** (the app closed, D329). A save while Mem is away
waits in the outbox and goes in later (D329 (4)). Recall says it can't look back right now, never
"I forgot" (D590). VERIFIED (design).

**Where it falls short of "one memory everywhere".**
- **The conversation with the partner isn't in the shared memory.** Ducter writes the person's own
  stated preferences and decisions (`memory_add`, grounded, D490), its files when asked (D566) and
  computer rules (D538). It "never mirrors the channel"; finished window transcripts go to Mem only
  on opt-in (`design/system.md` "Writes to Mem"). Tasks' own sessions are saved as threads by the
  plugin. So the person's Claude Code can recall "prefers pnpm", but not "what did I ask Ducter
  about the visa on Tuesday". For the consumer, this partner is where they talk most, so their
  biggest source of context is missing from "one memory". DOCUMENTED (system.md) + INFERRED (effect).
- **Sign-in is a copy-paste across two apps** (Mem's Connectors page → a link → Ducter's field). No
  device-code or browser-return sign-in exists in Mem (`nmem connect --help` takes only a link, a
  workspace URL with a key, or `--url/--api-key`; VERIFIED; todo B16). research/254 §2 rates it 4/5
  smooth for someone who already has Mem. For a consumer with no Mem account yet, it means leaving
  Ducter to sign up, finding Connectors, generating a link and coming back. INFERRED.

### 1c. The fresh user (never heard of a subagent, no Mem, no other agents)

**Setup and the first time.** Nothing about Mem or Bridge. The partner remembers the conversation
by itself (D123's digest/window/recall). Agent messaging is not in their Settings list, only one
quiet line at the end of the Partner page (D332). VERIFIED (design). This is right by D169 and
AGENTS.md "Concepts are shown, not explained".

**Daily use and failure.** If they say "remember this" with no Mem, the conversation keeps it and
nothing is pitched (D563, `design/scenarios.md` K7c). If they ask how to connect, one answer leads
to Settings › Memory. DOCUMENTED.

**Where it falls short.** Only at the moment they want it: the two steps, and the sign-in
copy-paste above. A fresh user never meets Bridge's place step, because it needs agents of their
own (D332).

### 1d. The self-hosted developer of #284 (a fourth seat that matters for trust)

A Mem server of their own behind HTTPS `/remote-api`, and Ducter on another device.
- Before 0.1.112, Bridge stopped at a Cloud-only route (403).
- Since 0.1.124 (D730), the row says **你自己的 Nowledge Mem 服务器** and is gated on nmem ≥ 0.10.126.
  On an older CLI the step is **这台电脑上的 nmem 要更新 · 更新** (a pending step, not the failure red).
  A server without the capability says **这个 Nowledge Mem 服务器还没开放收发 · 再看一次**.
- The place step is D705's pick. Send/reply carry a stable `--request-id`, with an exact retry
  while Mem says `retryable`.
- Disconnecting says it stops only this computer.
- Local leaves out wait/watch/follow/receipts, so arrivals come on the partner's minute check and
  there is no 已读.

VERIFIED (D730, the issue thread). **Every Local claim is checked only over the fake nmem.** "Still
owed is the check on a real self-hosted 0.10.126 server over /remote-api, including what its
passive `bridge setup` returns for the place pick" (the #284 comment of 2026-11-30;
`design/bridge.md:76-79`). DOCUMENTED.

## 2. The place question: "bridge setup asks to pick a space — 这个体验对么?"

**What the person sees today (VERIFIED, `apps/web/src/i18n.ts:305-311`, D705).** On Agent
messaging, the setup's place step is titled **有几个只有你能看到的地方** and says **Nowledge Mem
里有几个只有你能看到的地方，没标哪个是默认。挑一个，你的 agent 就从那里找我。** It lists one choice row per
place. Each row shows the label and one fact: a memory count, a last write, readers, or
**编号 {short id}**. Overview carries the need **你的 agent 还找不到我：Nowledge Mem 里有几个只有你能看到的地方，挑一个。**
It appears only when Mem's passive setup says `selection_needed`, there are several
`kind:"personal"` candidates, and none is marked `write_default`/`recommended`
(`bridge-link.ts:905-907`). One marked place connects with no question.

**Is it right? Not yet, for four reasons.**
1. **The pick changes almost nothing the person can feel.** On Cloud the home reads every Space the
   identity is in through one identity inbox (D400). On Local, Ducter keeps one Context per readable
   Space (`design/bridge.md:44-46`). Either way the home reads every Space, and replies go back in
   the message's own Space. The picked place is only the connection's anchor. A question whose
   answer barely matters spends attention: it breaks "decisions carry defaults" and "needs your
   attention only when it truly matters" (`motivation.md`). INFERRED from VERIFIED design.
2. **The rows can't be told apart with real data.** research/253 VERIFIED that 0.10.125's
   candidates carry only `id, kind, label, readers, write_default, recommended`: no count, no time,
   no description. Every personal place has one reader, so the real fact on each row is
   **只有你能看** or **编号 4e74…**. Two places with the same label then differ only by an id. "Pick
   one" with nothing to go on is a guess forced onto the person.
3. **Mem already has an answer Ducter ignores here.** For writes, D575 adopted Mem's own write
   target: `nmem --json context`'s `.active_space.write_target` with its `reason`. On this Mac it is
   `{personal-4e74…, personal_zone}` (VERIFIED in D575). Ducter reads it for files
   (`packages/core/src/mem-files.ts:148`) but not for the Bridge anchor. So memory saves can land
   in one personal place while the person is asked to pick another for Bridge. Ducter then has
   four places resolved four ways: the persona's Space (D141), memory writes (D572/D575), files
   (D566), and the Bridge anchor (D705).
4. **The author's own standing preference.** Picking a Space must not be a step of everyday
   communication: "不得把…挑Space或复制技术标识当作日常通信必经步骤。此前一次明确身份/Space授权是权限边界要求，不等于用户必须理解技术术语或重复配置"
   (Mem memory "Bridge 产品推进", 2026-11-03; read-only search). A one-time authorization is fine.
   A question built on ids is not.

**What #284 requires, and what it doesn't.** The issue asks for "an explicit/default Space choice;
never silently choose one". A shown default the person can change satisfies that: it is
explicit, it is not silent, and the connect is still their Go or their own home's stated automatic
connect. Mem's CLI rule ("never chooses one for you") binds the CLI. It does not bind Ducter from
naming Mem's own `write_target` as the default and saying so.

**Recommendation.** The place has one resolver, and Mem's own answer comes first:
`write_target` when its reason is personal and it is among the candidates, else Mem's
`write_default`, else `recommended`. With one of those, the step is done and says one line:
**你的 agent 在「{label}」里找我 · 换一个**. The list appears only behind **换一个**, or when Mem gives
no answer at all. Then the rows lead with real facts read from `spaces list/show`, and the id is
never the first fact. It stops being an Overview need: Bridge is optional, and nothing is lost
while it waits. On the Mem side, ask that Local's passive `setup` mark `recommended` on one
personal candidate, as Cloud's does (0.10.124+, research/237). Then `selection_needed` without a
mark becomes rare everywhere.

## 3. Built vs. only designed

| Area | Built (code + tests) | Live-checked | Only designed / owed |
|---|---|---|---|
| Persona identity, recall, grounded saves, outbox, Fix/Forget, Working Memory | yes (D141, D329, D490, D652, D708, D710, D368) | partly (D63 write 2026-11-09; research/254) | D710 EVOLVES edge live; `m feedback` absent in Mem (VERIFIED help) |
| Mem in tasks and on other computers (plugin as persona, `/mem` relay) | yes (D168, D393, D366) | half (D366 install on bare Ubuntu) | D393 live on haswell; Codex plugin carry; older worker relay (todo "Deep Nowledge Mem integration") |
| One Nowledge Mem setup, D646 states | yes (D664, D646) | on the author's Mac | iOS Simulator walk (todo) |
| Bridge on Cloud: auto-connect, wide inbox, X1/X2/X3, contact tests, receipts | yes | **yes**, 2026-11-25 (D557) | D334/D400 live reads on hel; D324 leftover Mac connection; B18/B19 asks unposted |
| Several personal places (`pick_space`) | yes (D705) | **no** (fake shape; the real candidates lack the facts) | the reporter's host |
| Local Bridge (#284) | yes (D694, D730) | **no** | installed self-hosted 0.10.126 host; Local `setup` shape; multi-Space Local |
| Named native sessions as targets | no | no | not designed |
| Ducter's own conversation findable from other tools | no (system.md: opt-in transcripts only, unbuilt) | no | not designed |
| Sign in without pasting | no (Mem has no device code) | no | todo B16 |
| A consumer AI reaching the persona (J5) | no | no | waits on Mem's remote-MCP delegation (#8956) |

## 4. Gaps ranked by attention and trust value

Ranked by how much attention each saves or trust each protects. The weight is felt frequency ×
severity × reach across the three people.

1. **A low-consequence question with nothing to go on (the place pick).** It spends attention and
   carries an Overview need, while Mem's own answer is unread (§2). Reach: Mem users with several
   personal places, and every self-hosted user. Trust: medium (an unexplained question).
2. **Local Bridge unproven on a real host (#284).** A real tester is waiting. Shipped words claim
   things checked only over a fake ("the partner reads the place you picked there"). If Local's real
   `setup` shape differs (`kind` missing, for example), the row falls to `local_mem` and says
   "this computer's Mem can't help". That breaks 放心 for the one person who reported it
   (private 0.10.126 §5.4, INFERRED).
3. **Mail may land on a computer nobody reads, on the author's own homes.** The D324 leftover and
   the unrun D334/D400 live reads. Severity is high (a lost request is the opposite of "reports to
   you"). Reach: the author and anyone with two homes.
4. **Sign-in is a paste across two apps.** It is the first-time cost for the consumer and the fresh
   user, and it is Mem's step to remove (device code). Ducter can still shorten it.
5. **One memory is missing its biggest source: the conversation with the partner.** Felt as
   "Claude Code doesn't know what I told Ducter". Reach: everyone with Mem. Needs a principle-level
   call.
6. **"That session" can't be reached, only "that tool".** For the developer running several Claude
   Code windows, S2 reaches whichever session reads the identity mailbox. Mem shipped opt-in named
   windows (#11562), and Ducter doesn't read them.
7. Smaller, with existing todos: Local has no long-poll, so arrivals take up to a minute (Mem's to
   add); duplicate notifications from Mem (D400, Mem's per-connection switch); `nmem ask` unused
   for "what do you remember about me" (one grounded call instead of two searches; needs the D175
   eval); J5 blocked on Mem.

## 5. The top 6 buildable items

Each item lists who it serves, its scope (S ≤ 1 day, M 2–4 days, L a week or more), the files, a
test plan, and the one decision the author owes.

### 1. One place, Mem's own answer first (the place step reworked) — **S/M**
- **Who and moment.** The Mem user with several personal places, and the self-hosted developer.
  Agent messaging connects by itself with one line, **你的 agent 在「{label}」里找我 · 换一个**,
  instead of asking. The list is behind 换一个, or shown when Mem gives no answer. Memory writes,
  files and the Bridge anchor use the same resolver, so "your place" is one place.
- **Files.** `packages/core/src/bridge-link.ts`: `personalSpace`/`pickCandidates`, read `context`'s
  `write_target` through the reader already in `packages/core/src/mem-files.ts:148`, moved to a
  shared `mem-place.ts`, plus `spaces list/show` facts for the rows. `packages/protocol/src/index.ts`
  (`BridgeView.placeWhy: "mem_target" | "mem_default" | "recommended" | "picked"`).
  `apps/web/src/{mem-setup-view.tsx,mem-view.ts,i18n.ts,i18n-settings.ts}` and Mac
  `apps/desktop/internal/{views/memsetup.go,views/memory.go,i18n/settings_home.go}` (the done step's
  line, 换一个, no Overview need for `pick_space`). `design/{bridge,settings,product-model}.md`,
  `docs/settings.md`.
- **Tests.** Core `bridge-link-284.test.ts` over the fake nmem: write_target personal among three
  unmarked → `ready` with that place and no pick; write_target shared (hel's `key_write_space`) →
  still asks; a remembered pick wins over write_target; 换一个 lists the places with
  `spaces`-derived facts and never an id first. `mem-files.test.ts` and the new resolver agree on
  one place. Web `mem-pick-space-284.test.ts` and Mac `mem_pick_space_284_test.go` for the line, 换一个
  and the absent Overview need. Shots under `.shots/place/` (320/1000/1150, zh/en, light/dark).
- **Decision.** May Mem's `write_target` (personal reason) be the Bridge anchor without asking,
  said in one line with 换一个? This amends D705 (4)'s "never a guess" with "Mem's answer is not a
  guess". Proposed default: yes. Also: may we ask Mem to mark `recommended` on Local's `setup`?
  Proposed default: yes, as a nowledge-co/mem issue.

### 2. #284 closed for real: the installed self-hosted acceptance — **M**
- **Who and moment.** HamsteRider-m and every self-hosted developer. The Local journey is proven on
  a real `nmem-server` 0.10.126 over `/remote-api`, from a second device. Then the issue closes with
  facts, not fakes.
- **Files.** A read-mostly kit, `packages/cli/src/live-check.ts` (a `bridge-local` check: status,
  passive setup shape, the place step, connect on Go, one send and reply with `--request-id`, a
  forced retryable unknown, `outbox`/`inspect`, revoke). Any shape fixes in
  `packages/core/src/bridge-link.ts` (`local_mem` vs `pick_space` on Local candidates) and
  `packages/partner/src/bridge.ts` (`memberOf` via `sender.custodian_id`).
  `packages/partner/eval/fake-bridge-nmem.ts` gets the real Local shapes. `design/bridge.md`
  "Still open", `research/` notes.
- **Tests.** Run the kit against a scratch `nmem serve` on haswell (its own data dir and its own
  throwaway member, never the author's Mem) reached from the Mac over HTTPS. Record each answer's
  JSON shape into the fake. Then the existing `bridge-link-284-local`/`bridge-0121` suites go green
  on the real shapes. One and three personal Spaces. Post the result on #284 and ask the reporter
  to rerun.
- **Decision.** Go to stand up a scratch self-hosted Mem server on haswell (it writes only to that
  scratch server; does it need a Mem license key?), or rely on the reporter's host alone. Proposed
  default: the scratch server, plus the ask to the reporter.

### 3. Every message lands where someone reads: the mailbox health check — **S/M**
- **Who and moment.** The developer with more than one home (the author first). Agent messaging
  shows, read-only, which home reads, which Spaces it reads, and when the last message arrived.
  A second reader or a stuck Space becomes the existing one-fix row. The author's homes get
  cleaned up once.
- **Files.** `packages/core/src/bridge-link.ts` (`connections list` per look, already read; add
  `lastArrival` from the Log), `packages/cli/src/live-check.ts` (`ducter check run bridge-health`:
  read-only `connections list`, `notices status`, per-Space reachability, the last inbox read).
  The D334 `bridge.unread` problem row in `apps/web/src/memory.tsx` / Mac
  `views/peers_pane.go` (todo's owed words: **{name} 收不到「{label}」里发给它的消息…**).
- **Tests.** Core tests over the fake: two home labels → the row; a per-Space reader is not a home;
  a Space with `unread` → the row with 再试一次. The live part on hel and the Mac (ssh, read-only):
  the check's output, then the D324 revoke of the Mac's leftover only on the author's Go.
- **Decision.** Go to revoke the Mac's 2026-11-13 leftover `ducter` connection (a Mem write) once
  the read-only check confirms it. Proposed default: yes, through hel's **只留这台**.

### 4. Sign in without pasting — **M** (Ducter's half now; Mem's half asked)
- **Who and moment.** The consumer and the fresh user at **登录你的 Nowledge Mem**. Today the
  person leaves for Mem's Connectors page, generates a link, copies it and pastes it back. Ducter's
  half: **去 Nowledge Mem 拿登录链接** opens Mem's exact page (Cloud: the Connectors page; app: the
  app). When the window regains focus with a fresh `nmem_connect=` link on the clipboard, the field
  offers **用刚复制的链接登录** (one tap, read only on focus, never stored or logged, D597's
  scrubbing). Mem's half: a device-code or browser-return flow (B16), so it becomes one tap.
- **Files.** `apps/desktop/internal/views/memsetup.go` (NSPasteboard read on focus, Mac only),
  `apps/web/src/mem-setup-view.tsx` (the link button; the web offers paste, no clipboard polling),
  `packages/core/src/bridge-link.ts` (Mem's page URL per `where`), i18n in both clients,
  `docs/settings.md`.
- **Tests.** Mac view test: a link-shaped clipboard on focus shows the offer, and a non-link shows
  nothing. The link never reaches logs (the existing `hideMemSecrets` scan). Web test: the button's
  URL per `where`. Shots of the step before and after.
- **Decision.** Reading the clipboard on focus for a link-shaped string. Is that 放心 enough?
  Proposed default: yes, Mac only, offer only, never auto-redeem. And the go to ask Mem for a
  device-code `nmem connect`.

### 5. The conversation with the partner, findable from the person's other tools (opt-in) — **M**
- **Who and moment.** The consumer and the developer. In Claude Code: "what did I decide with
  Ducter about the visa?" Mem's thread search finds it, because each closed segment's digest (D123,
  1–3K tokens, already written) goes to Mem as a thread under the persona, with `source_app =
  ducter` and the Log pointer as provenance. It is never the raw channel and never another
  person's words from a chat app.
- **Files.** `packages/core/src/mem-cli.ts` (thread write), `packages/partner/src/memory.ts` or a
  new `packages/core/src/mem-threads.ts` (on segment close, when the switch is on),
  `packages/protocol/src/index.ts` (a Memory setting), the Memory pane in both clients,
  `design/{system,memory}.md`, `docs/privacy-and-safety.md`.
- **Tests.** Core: a closed segment with the switch on writes one thread with provenance and no
  secret-shaped text (the existing refusal), is idempotent by segment id, and writes nothing with
  memory off or the switch off. A fake-Mem round trip: `t search` finds it. A live write only on
  the author's Go, as a scratch identity (D63's pattern).
- **Decision.** This is a principle-level change: `system.md` says Ducter "never mirrors the
  channel". Are digests, not transcripts, allowed as threads, and is it off or on by default?
  Proposed default: digests only, an opt-in switch on Memory, offered once after the first 想起了
  from another tool.

### 6. Reach the exact running session, not just the tool — **M**
- **Who and moment.** The developer with three Claude Code windows. "问问 hawdb 那个 Claude" finds the
  window its owner named and opted in (`bridge session prepare --name … --discover-from
  authorized-spaces`, #11562). `bridge_contacts` folds `native_directory` results into the card as
  **「hawdb」那个 Claude Code 窗口**. The send goes there, and the answer comes back linked (S2).
- **Files.** `packages/partner/src/bridge.ts` (`contacts` reads `native_directory` and
  `--window-cursor`; send by the returned handle), `packages/partner/eval/fake-bridge-nmem.ts`, the
  card copy in `packages/protocol`/clients, `design/bridge.md` S2. The `bridge_contacts`
  description changes, so D175's eval is owed.
- **Tests.** Partner `bridge-out` tests over the fake: a named window and a role card for the same
  tool → the named one wins when the person names it; an unnamed ask keeps today's role path. New
  eval scenarios `bridge-named-window-{zh,en}`. `bun run eval:partner --model haiku --against
  latest`.
- **Decision.** Adopt named windows as targets the partner can pick by the person's words. Proposed
  default: yes, only windows their owner opted in, never preparing a window on its own.

## Implications for Ducter

- The memory side is deep already (research/254). The Bridge side is deep on Cloud and live-proven
  (D557). What is left is **trust in the edges**: the place question, the unproven Local host, and
  whether mail lands where someone reads. Items 1–3 are cheap (S–M) and need four Go's from the
  author, not new design.
- The answer to "这个体验对么?" is **not yet**. Asking is right only when Mem has no answer.
  Ducter should take Mem's own `write_target`, else its marks, say the place in one line, and keep
  the list behind 换一个. That fits #284's "explicit, never silent" and the author's 2026-11-03
  rule that picking a Space is never an everyday step.
- "One memory everywhere" holds for identity, tasks and other computers (the relay, the plugin as
  the persona). It has two holes for people: the partner's own conversation is invisible to the
  other tools (item 5, a principle call), and the first sign-in is a paste (item 4, half Mem's).
- Two asks to the Mem team fall out: `recommended` on Local's `setup`, and a device-code sign-in.
  They are the same author on both sides, so they are cheap to raise.

## Summary

Today the developer meets Bridge with nothing to tap (auto-connect, wide inbox, live-checked on
Cloud). The consumer meets Mem only in Settings › Memory, through two steps whose second is a
copy-paste. The fresh user meets neither, by design. The weakest seam is the newest one: with
several unmarked personal places, Ducter asks the person to pick an anchor Space that changes
almost nothing they can feel. The rows carry only ids to tell the places apart, and Mem's own
`write_target` goes unread. Ranked plan:

1. One place resolved from Mem's own answer (S/M).
2. #284's real self-hosted acceptance (M).
3. A mailbox health check, plus cleaning up the author's homes (S/M).
4. Sign-in without pasting (M, half Mem's).
5. Opt-in conversation digests as Mem threads (M, a principle call).
6. Named running sessions as Bridge targets (M, eval owed).
