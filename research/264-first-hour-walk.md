# 264: The first hour on a bare computer, walked as a fresh user

Date: 2026-12-04. Source item: research/private/261 item 5. Built as D823 (below, "Implications").

**Who.** Someone who has never heard of a subagent installs Ducter on a new Mac with no Claude Code,
no Codex and no Nowledge Mem. **What they want.** A partner that answers, then takes something off
their hands. **The bar.** D36: 好用, 顺滑, 赏心悦目, 放心, 惊喜.

## How it was walked

- The CLI from this branch (0.1.163) run as `ducter up` and `ducter up --headless` with an empty
  `HOME`, an empty data dir, `PATH` holding only the shipped Bun and `/usr/bin:/bin`, and
  `DUCTER_SCRIPTED_MODEL=1` (the demo's scripted runtime behind real MCP tools). Ports 7943 to 7962,
  never 7777; the author's homes and sign-ins never touched.
- The web client in headless Chrome (`apps/web/shot-first-hour.ts`, driving `apps/web/cdp-lite.ts`):
  390x844 (iPhone UA, touch) and 1180x800, light and dark, zh and en, 2x. Steps: first open, name,
  first message with no plan (D440), the nudge, Settings › Your devices, a fake `claude` dropped on
  `PATH` (`--version` and `auth status` only, logged in), the first task, its report, Settings,
  Memory, Add a device and phone pairing.
- The Mac app through `ui.Tester` (`apps/desktop/internal/views/firsthour_walk_test.go`), 1150x800 at
  2x, light and dark, zh and en: the first-run setup on a fake backend (checking, fresh, installing,
  sign in, name, starting), then the live conversation, Settings, Partner, Memory, Your devices, Add a
  device and pairing against a real bare home over its socket.
- Shots: `.shots/first-hour/before/{web,mac}/NN-step-lang-width-theme.png`, after the fixes
  `.shots/first-hour/after/{web,mac}/`, tight 2x crops of each fix as `after/web/crop-*.png` (the key card's door, the first-result line) and `after/crops/` (the Mac's door and hello). The Mac walk renders one app into a light and a dark tester; only the tester that sends scrolls with the send, so the dark Mac shots after a send show the list where it was (a test artifact, not a finding).

**Environment caveats.** The author's Mac has `/Applications/Codex.app`, `/Applications/Nowledge
Mem.app` and `cua-driver` installed; the probes see them through the app bundles even with a scratch
`HOME`. So in the shots Codex reads "Installed; sign in" and Mem reads "Nowledge Mem isn't open"
(`mem_closed`); on a bare Mac they would read "not installed" and `install_mem`. Findings that rest
on these are INFERRED. No real installer, real agent sign-in or real Mem was run.

## Findings, by how much they hurt

| # | Finding | Tag | Where seen | Fixed? |
|---|---|---|---|---|
| 1 | **`ducter up` on a bare computer refuses to start.** It prints a Claude `curl` line and "Run the line above, then start again". The window it would open already installs Claude Code or Codex and takes an API key (D440), so the refusal is the only dead end of the hour, at its very first minute. | VERIFIED (terminal) | CLI | Yes: starts and says where to finish |
| 2 | **The first screen opens below the hello.** The conversation lands at its end, so at 390 the person sees "Paste an API key and I can start" and a Google Gemini route before any greeting; who is speaking and why a key is asked are off screen. On the Mac at 1150 the hello is cut off the same way. | VERIFIED | web 01 390, Mac 06 | Yes, both |
| 3 | **The words name two ways, the screen offers one.** The hello and the kept line say "Sign in to Claude Code or Codex, or paste an API key", but the conversation holds only the key card; installing an agent lives in Settings › Partner › Add an AI agent, which a fresh user has no reason to open. | VERIFIED | web 03/04, Mac 06/07 | Yes, both: a quiet line and Add an AI agent on the card |
| 4 | **The first finished task is never marked on the web or phone.** The Mac says "Your first task is done. Everything I finish comes back to you like this, with how I checked it." once; `docs/getting-started.md` promises it; the web and the phone said nothing. | VERIFIED | web 07, Mac code | Yes, web and phone |
| 5 | After an agent arrives, the greeting still says "I have nothing to think with yet" until the next message; nothing marks the moment the partner can think (惊喜 missing). The kept message is answered (D440 holds). | VERIFIED | web 05-agent-ready-conv | Yes, both (D-PENDING): the blind sentence drops and the partner says once it can think now |
| 6 | The doctor's words read as a developer tool: "Ducter needs at least one AI it can work with: Claude Code, Codex, pi or DeepSeek Harness" (harness names a fresh user can't place), Claude required and Codex optional although either works, a doubled space in zh "未安装 （可选）", and "(your partner starts without knowing you) (optional)". | VERIFIED (terminal) | CLI | Yes (D-PENDING): any one agent is enough; pi and DeepSeek Harness behind `--verbose` |
| 7 | Phone pairing on a fresh home is a concept before a step: "Nothing outside reaches {computer} yet, so a phone can't either. Turn on From outside first." One button, so not a dead end, but it asks the person to learn From outside. | VERIFIED | web 10, Mac 13 | Yes, both (D-PENDING): the step and Set it up for me first; same Wi-Fi not built (todo) |
| 8 | Settings' first open says "One thing needs a look. Nowledge Mem isn't open", and Memory "One step didn't go through". | INFERRED (env: Mem.app present) | web 08/09, Mac 08/10 | No; recheck on a bare Mac |
| 9 | Your devices says "I run here" with no hint that nothing can think yet; "Ducter on each computer" and "Update automatically" are the first rows a fresh user meets there. | VERIFIED | web 05, Mac 11 | Yes, both (D-PENDING): I run here, no AI agent yet; the web head offers Add an AI agent |
| 10 | The Mac first run's body says "Ducter works through the AI plan you already have", which presumes a plan; its key row sits outside the agents' sunken card, so its button's right edge does not line up with the Install buttons. | VERIFIED | Mac 01/03 | Yes (D-PENDING) |
| 11 | The scripted demo answered an English task in Chinese, because the task's system prompt (Chinese parts) decided the language over the brief. A demo-only bug, but every shot and screen recording of the demo carried it. | VERIFIED | web 06/07 en | Yes |
| 12 | Text buttons on the key card sit one padding in from the card's left edge when they wrap under their line at 390 (Or use OpenRouter). | VERIFIED | web 03 390 | The new Add an AI agent uses the shared `flush` text button; Or use OpenRouter now too (D-PENDING) |
| 13 | No name step on the web; the Mac first run asks it, the CLI only on a TTY. The partner is "Ducter" until renamed in Settings › Partner. | VERIFIED | web 02, Mac 04 | No (by design today) |

Things that held: the D440 hold (a first message kept, answered once an agent is ready) on a real
home; the key card's routes and their wording in both languages; the first task opened by a sentence
and reported back; Tasks showing it; both themes; no layout break at 390 or 1180.

## Implications for Ducter

- `ducter up` starts when the only thing missing is an AI agent, and says the window will finish it.
  Anything else missing (Bun, git, the port) still stops it.
- Until the person has said anything, the conversation opens on the partner's hello on every client.
- The conversation's key card carries the other way the partner names: "Or install Claude Code or
  Codex, on your own plan." with Add an AI agent, opening Settings › Partner.
- The first-result line is said on the web and phone as on the Mac: once per device, only for a task
  seen finishing live, never when the Log already held a finished one.
- The demo's scripted tasks answer in the brief's language.
- Owed to the real bare-Mac walk: the real installer (`install.sh`, the DMG), a real Claude Code or
  Codex sign-in from the Add an AI agent rows, a real Mem install from Memory, a real phone; and the
  unfixed items 5 to 10.

**Summary.** On a bare computer the hour broke first at `ducter up` (a refusal where the window
could finish the job), then on the first screen (the hello off screen, two ways named and one offered)
and at the first result (silent on the web and phone). Those four are fixed on both clients and the
CLI; the stale greeting after an agent arrives, the doctor's developer words, pairing's From outside
concept and the Mem readings (environment-confounded here) stay owed.
