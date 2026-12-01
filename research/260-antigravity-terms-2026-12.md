# 260: Antigravity's terms, December 2026: headless and other harnesses permitted; how agy says its quota

Date: 2026-12-01. Asked by the author: "Google 更新 tos 了哈，agy -p 是合法的了，而且获取 quota 也是合法的了，
你看看我们是不是有些东西以前不能做现在能做了". Follows research/236 (2026-11-26), which D594 rests on.

Tags: VERIFIED (read in the source or the code myself), DOCUMENTED (a vendor page says so),
INFERRED (my reading). Pages read 2026-12-01 (the FAQ, headless and usage pages as Markdown from
`antigravity.google/<page>.md`; the terms page through its rendered text). No agy was run.

## 1. What Google's pages say now

**Antigravity Additional Terms, §6** (https://antigravity.google/terms), DOCUMENTED. The page
renders its text client-side; read through a fetcher, in fragments:
- prohibited: "(a)" "using entitlements or credentials (such as OAuth tokens)" "provided by the
  Antigravity service directly within third-party software, tools, or services" "outside the
  official Antigravity runtime"; "(b)" "modifying or bypassing the Antigravity runtime",
  "repurposing the Antigravity harness to act as a raw model proxy for an external agent loop or
  inference backend"; "(c)" "sharing, pooling, or reselling individual entitlements across
  multiple users";
- then: "However, running the unmodified Antigravity harness through its supported interfaces"
  … "calling it as a tool or subagent from another harness", "using the Antigravity CLI in
  headless mode", "configuring it through supported customization and extension mechanisms"
  … "is permitted.";
- "Violations may result in suspension of your Antigravity access with an appeal path for
  re-enablement."
- §4 (AI Agents) speaks of agents that "perform actions or tasks on your behalf in a supervised
  or autonomous manner".
- No date on the page.

**Antigravity FAQ** (https://antigravity.google/docs/faq, `faq.md`), DOCUMENTED, verbatim:
- "Can I use third-party software (such as Claude Code, OpenClaw, or OpenCode) with my
  Antigravity account?": "Under our Terms of Service, you may not use Antigravity entitlements or
  credentials (such as OAuth tokens) directly inside third-party software, tools, or services
  outside the official Antigravity runtime. You also may not modify or bypass the Antigravity
  runtime, repurpose the Antigravity harness as a raw model proxy for an external agent loop or
  inference backend, or share, pool, or resell individual entitlements across multiple users."
  "Running the unmodified Antigravity harness through its supported interfaces is
  permitted—including wrapping it with a third-party UI (for example, via Agent Client Protocol),
  calling it as a tool or subagent from another harness, using the Antigravity CLI in headless
  mode, or configuring it through supported customization and extension mechanisms (such as
  custom agents, MCP servers, skills, rules, hooks, plugins, or supported prompt extensions)."
  "Violations may result in suspension of your Antigravity access with an appeal path for
  re-enablement, and have no impact on your broader Google account."
- "Can I use Antigravity CLI headless mode from another harness or share accounts?": "Yes,
  running the unmodified Antigravity CLI in headless mode (`agy -p`)—including calling it as a
  tool or subagent from another harness—is permitted under our Terms of Service. However,
  repurposing the Antigravity harness as a raw model proxy for an external agent loop or sharing,
  pooling, or reselling individual entitlements across multiple users is not permitted."

**What changed since research/236** (DOCUMENTED, by comparing the two reads): on 2026-11-26 the
FAQ asked "Why *can't* I use third-party software …" and answered "Using third-party software,
tools, or services to access Antigravity is a violation of our terms", and "`agy -p` is intended
for direct scripting and CI workflows"; wrapping `agy` in third-party tools "is not supported under
consumer plans". §6 then said "Using third party software, tools, or services to access the
Service (e.g. using OpenClaw with Antigravity OAuth) is a breach of this Agreement." Both are gone.
The change landed between 2026-11-26 and 2026-12-01; neither page carries a date, and the
changelog (https://antigravity.google/docs/changelog, latest v2.37.0 of 2026-11-30) has no entry
for it (its v2.30.0, 2026-11-09, "The terms you see when you first sign in have new wording", is
older than research/236's read).

**Quota.** No page names reading quota, by hand or by a program, as allowed or not (DOCUMENTED by
absence: terms, FAQ, Plans). What the pages do say:
- `/usage` (alias `/quota`) "refreshes your model configuration and quota status from the backend
  and opens an interactive TUI panel"; quotas per model group, "The models in a group share a
  weekly limit and a five-hour limit"
  (https://antigravity.google/docs/cli/commands/usage, DOCUMENTED).
- Headless mode (https://antigravity.google/docs/cli/headless, DOCUMENTED): "`-p` (`--print`,
  `--prompt`)"; "`--output-format` `text` (default), `json`, or `stream-json`"; "Slash commands
  that the CLI can respond to directly (such as `/model` and `/usage`) produce a text report
  rather than a standard event stream. A streaming session can't use these types of slash
  commands."; its fix: "Run `agy -p /model` as an entirely separate, standalone command."
  "Headless mode uses your cached credentials."
- Plans (https://antigravity.google/docs/plans): "You can view baseline quota usage across models
  on the Settings page"; Pro "refreshed every five hours until the weekly limit is reached";
  "Usage limits for this service are subject to modification."

So the author's "获取 quota 也是合法的" rests on the general permission (headless `agy -p`, from
another harness) and the documented standalone `agy -p /usage`; no clause speaks to quota on its
own (INFERRED). The old prohibition on "polling quota" was never on a Google page: research/236
found it only in a screenshot's summary and the forum's strictest replies.

**The JSON shape of `agy -p /usage --output-format json`** is not on Google's pages. OAR 0.141.3
(`runtimes/antigravity/account-usage.js`) records it from a signed-in agy 1.5.7 on 2026-11-12
(VERIFIED in OAR's code, [env] there): `status: "SUCCESS"`, `num_turns: 0`, `conversation_id: ""`,
`command.name: "usage"`, `command.data.groups[]` (a group name and `buckets[]` of `id`, `name`,
`window` `5h`/`weekly`, `remaining_fraction`, `reset_time`). It answers without an agent turn. Signed
out, the same command starts agy's interactive login and waits, so `agy models` goes first.

## 2. What still isn't allowed, and what Ducter does

| Still prohibited (DOCUMENTED) | Ducter (VERIFIED in code at this branch) |
|---|---|
| Antigravity credentials or OAuth tokens used directly inside third-party software | Never: agy signs in with its own `agy acp --login`; `agy models` answers sign-in; no token path anywhere (D594 (3)). **OAR's own quota reader decodes the account's email from agy's token file** (`token-email.js`, `readAntigravityTokenEmail`), so Ducter does not call it; it reads `/usage` itself. |
| Modifying or bypassing the runtime | Never: the unmodified `agy` binary from Google's manifest (sha512-checked), `agy acp` over ACP. |
| The harness as a raw model proxy for an external agent loop | Never: agy runs its own agent loop and tools on a task Ducter hands it; Ducter's partner never thinks through agy (`partner: false`). |
| Sharing, pooling or reselling one person's entitlement | Ducter is one person's; workers are that person's computers. A server shared by several people is not a Ducter shape. |

Now named as permitted (DOCUMENTED) and what D594 had held back on its account:
- **Headless and as a tool or subagent of another harness**: a task Ducter starts (ACP, or `-p`),
  including one Ducter starts by itself (a routine, a Keep's round, a wake at a time or a check).
  Neither page distinguishes a run the person asked for in the moment from one a schedule starts;
  §4 speaks of agents acting "in a supervised or autonomous manner" (INFERRED: unattended runs are
  inside "calling it as a tool or subagent").
- **Configured through supported extension mechanisms** (MCP servers, rules, hooks, skills,
  "supported prompt extensions"): Ducter's MCP over the stdio bridge and its brief appended
  through agy's own `_meta.antigravity.systemPrompt.append`; research/236 §2 had both as unclear.
- **A third-party UI over ACP**: what Ducter's task view is.

## 3. What is left unclear (INFERRED, each)

- **Rate.** Nothing says how often a program may run `/usage`. The forum's replies (research/236)
  warned against "rapid polling loops". Ducter reads a quota on demand (a task's context card, a
  limit hit, the partner's world line) and keeps a read 5 minutes (`USAGE_FRESH_MS`), never on a
  timer of its own.
- **The JSON envelope for a slash command** is OAR's observation, not Google's text; the docs say
  "a text report". A reply that isn't that JSON reads as unavailable, never guessed.
- **Credits.** `/credits` is documented as a TUI panel; not read (a used-up group with credits on
  still runs; Ducter learns a real stop from the session's own limit error).

## Implications for Ducter

1. Antigravity is no longer direct-only: its tasks can wait (a time, a check, an event), the
   partner can park one, routines and Keep rounds can run on it, a usage limit waits for the reset
   (or the same model elsewhere, D503) instead of stopping. One decision supersedes D594 (1), (2),
   (5).
2. Its quota is read with `agy models` then `agy -p /usage --output-format json`, by Ducter's own
   reader (not OAR's, which reads the token file), and shown like Claude Code's and Codex's.
3. D594 (3) (no sign-in files) and (4) (the brief, Mem's bundle, MCP, ACP) stand; (4) is now
   documented as permitted rather than "parity with a reference client".
4. Not changed by the terms: `partner: false` (OAR refuses tool denial and a replaced system
   prompt: a technical limit, D416), `noWebTasks` (D241), `pickOnly` (D416's ordering).
5. Kimi Code and OpenCode stay direct-only on their own vendors' terms (D600).

**Summary.** Google's Antigravity terms (§6) and FAQ, as read on 2026-12-01, now permit running
the unmodified agy from another harness, headless `agy -p` included, and its extension mechanisms;
they still forbid using its credentials in third-party software, a raw model proxy and pooled
accounts. No page speaks to reading quota on its own; the documented `agy -p /usage` as a
standalone call is the means. Ducter lifts D594's direct-only and no-quota rules for Antigravity
and keeps its rule never to read agy's sign-in files, which is why it reads `/usage` itself.
