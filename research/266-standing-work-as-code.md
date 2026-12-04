# 266. Standing work as code: a Keep declared in a repo file (2026-12-04)

> **Research for the author's call; no decision is written.** The question (the author,
> 2026-12-04): Claude Managed Agents now has a Terraform provider; the author runs his team's loop
> work (the PR Babysitter, the review loop) on his Ducter, and a Keep whose whole definition lives
> inside one home's Log feels unengineered: hard to review, hard to scale, opaque to teammates. How
> should Ducter support standing work as code, lightly, without the consumer learning anything?
> Later the same day the author ruled out Terraform as too heavy: the provider is prior art for its
> ideas only (resources, desired state, plan, drift), and the design must be plain files Ducter reads
> itself, with no extra tool and no state file of its own (§3.9).
>
> Labels: **VERIFIED** (read in source or a live page this session), **DOCUMENTED** (a vendor page
> or a design note says so), **INFERRED** (judgment). Web pages were read as data. The provider was
> cloned `--depth 1` into the session scratchpad and read only (commit `233e00d`, 2026-12-02);
> nothing third-party was run.

## 1. What Anthropic shipped (facts)

The X post (`x.com/claudedevs/status/2128621163396088106`) did not load (HTTP 402). What it most
likely announces is below; that link is **INFERRED** from the dates.

### 1.1 Two ways to declare Managed Agents resources

| # | Claim | Tag | Source |
|---|---|---|---|
| F1 | An official Terraform provider, `anthropics/anthropic`, **0.1.0 "Initial public beta release", 2026-12-03**. It is "the only official source address"; community providers under other addresses exist (ippontech, jianyuan, modus-agendi, mozilla, …) | VERIFIED | `github.com/anthropics/terraform-provider-anthropic` CHANGELOG.md and docs/index.md; `gh search repos terraform-provider-anthropic` |
| F2 | It manages organization resources (workspaces, members, service accounts, federation, RBAC, spend limits, webhooks, telemetry) **and** Managed Agents resources | VERIFIED | docs/index.md, docs/resources/ |
| F3 | **`ant apply`** (the `ant` CLI ≥ 1.30.0) declares agents, environments, skills, memory stores, deployments and vaults **as Markdown, YAML or JSON files in the repository**. In Markdown the front matter is the request body and the prose fills the kind's text field (an agent's `system`, a deployment's first message). Files refer to each other by relative path | DOCUMENTED | `platform.claude.com/docs/en/cli-sdks-libraries/cli/apply` |

F3 matters more to Ducter than F1: Anthropic's own lightweight path is a Markdown file with front
matter, reviewed in a PR. It is not HCL.

### 1.2 Resources (the provider, VERIFIED in `docs/resources/`)

| Ask | Answer |
|---|---|
| Agents | `anthropic_beta_agent`: model (id, effort, speed), `system`, `tools`, `mcp_servers` (≤ 20, URL marked sensitive), `skills`, `multiagent` (coordinator / `multiagent_20261001`: subagents, workflows, advisor), `execution_identity`, `deletion_protection` (default true). Read-only `version` "starts at 1 and increments when the agent is modified" |
| Environments | `anthropic_beta_environment`: cloud (networking limited/unrestricted, `allowed_hosts`, packages) or self-hosted |
| Skills | `anthropic_skill` / `anthropic_beta_skill`: a folder of files (`source` path or inline `content`), each apply that changes a file publishes a new version |
| MCP connectors | Not a separate resource: `mcp_servers` on the agent, credentials in a vault matched **by URL alone** (DOCUMENTED, behavior page "Vault credentials"); `anthropic_beta_tunnel` for MCP tunnels |
| Schedules and triggers | **`anthropic_beta_deployment`**: "binds the agent to everything needed to run it autonomously: an environment, credentials, initial events, and an optional schedule". `schedule.cron` (5-field POSIX, IANA `timezone`, no `@daily`), `initial_events` (1–50: `user_message`, `system_message`, or `user_define_outcome` with a rubric and `max_iterations` ≤ 20), `budget` per run (`max_list_cost`, USD minor units), `resources` (GitHub repos with a write-only token, files, memory stores), `vault_ids` (≤ 50). Read-only `status` active/paused, `paused_reason`, `schedule.last_run_at`, `upcoming_runs_at` |
| Vaults and secrets | `anthropic_beta_vault`, `anthropic_beta_vault_credential` (`static_bearer`, `mcp_oauth` with refresh, `environment_variable` substituted only on `allowed_hosts`) |
| Memory | `anthropic_beta_memory_store`, `anthropic_beta_memory` (documents) |
| Other | Claude Tag (Slack) bundles and channels, organization webhooks, Bedrock variants |

### 1.3 State, plan/apply, drift

| # | Claim | Tag | Source |
|---|---|---|---|
| F4 | Terraform state "stores everything you configure in plain text", for Managed Agents: system prompts, tool schemas, memory content, inline skill files. Marking a value sensitive hides it from plans, not from state | DOCUMENTED | `…/sdks/terraform/behavior` "State and plan output" |
| F5 | Every provider block pins `organization_id`; the provider "stops if the credentials belong to another organization" before planning | VERIFIED + DOCUMENTED | docs/index.md; behavior page "Organization pin" |
| F6 | Drift: an object deleted or archived outside Terraform → the next plan warns and proposes to create it again. A skill version published elsewhere → "Skill changed outside Terraform" warning, and apply republishes the declared files. Memory documents agents edit: the docs advise `lifecycle { ignore_changes = [content] }` | DOCUMENTED | behavior page "Changes made outside Terraform" |
| F7 | `terraform destroy` **archives** agents and deployments permanently; `deletion_protection` (default on) makes destroy and forced replacement fail, and it is read from state so one apply can't both turn it off and destroy | DOCUMENTED | behavior page "Resources and what `terraform destroy` does", "Deletion protection" |
| F8 | `ant apply`: commit **`claude-lock.json`**, which records per file its resource `id`, `version`, `hash` (what was last sent) and `remote_hash` (what the API returned). "That's how a later run detects an edited file, or a resource changed outside these files." | DOCUMENTED | apply page "Commit claude-lock.json" |
| F9 | `ant apply` drift: a resource edited, archived or deleted outside the files (the Console) makes the plan end "This plan cannot be applied" and the command exits `refusing to apply`; `--force` overwrites. A deleted file leaves its resource in place with a warning (`--prune` removes it); a renamed file declares a new resource. It "can't adopt a resource you created in the Console"; the Console's **Export as code** downloads files with their own lockfile | DOCUMENTED | apply page "Edit and reapply" |
| F10 | `ant apply` in CI: `--dry-run .` on pull requests prints the plan for reviewers; `--yes .` on the default branch after merge; commit the lockfile even after a partial apply; "Run one apply at a time, because nothing locks the lockfile"; authenticate with workload identity federation | DOCUMENTED | apply page "Run ant apply in CI" |

So Anthropic's drift answer is the strict one: **the file wins, and an outside edit blocks the apply
until a person chooses** (`--force` or edit the file). Terraform's answer (re-plan to the file) is
the same in substance.

### 1.4 Runs, schedules, loops

| # | Claim | Tag | Source |
|---|---|---|---|
| F11 | A deployment's triggers are a cron schedule and a manual `run` endpoint; nothing else is in the schema (no event, webhook-in or "watch this" trigger) | VERIFIED (schema) | docs/resources/beta_deployment.md |
| F12 | Each firing writes a **deployment run** (`trigger_context` schedule or manual, `session_id` or `error`), listable with `has_error`; lifecycle and run outcomes go out as webhook events | DOCUMENTED | `…/managed-agents/scheduled-deployments` |
| F13 | Jitter up to 15% of the interval (5 s to 9 min); unpause resumes from the next occurrence and does not backfill; an unrecoverable error (archived environment, vault, subagent) records a failed run and **pauses** the deployment, and "Terraform doesn't resume it"; 1,000 scheduled deployments per organization | DOCUMENTED | scheduled-deployments page; behavior page "Paused deployments" |
| F14 | A deployment pins an agent version; "A deployment runs one version of its agent and keeps it even when the agent changes" unless re-pointed | DOCUMENTED | scheduled-deployments page "Failure behavior" |
| F15 | A run's state between runs lives in a memory store mounted into each session; sessions are stateful and "transcripts persist until you delete them" | DOCUMENTED | scheduled-deployments page (data handling) |

A "loop" in Managed Agents is a cron deployment. Each run is a fresh session, and memory is a
mounted store. Nothing in it waits on an outside fact.

### 1.5 Secrets

| # | Claim | Tag | Source |
|---|---|---|---|
| F16 | Secrets are **write-only** arguments (`*_wo`): sent to the API, never in state or plans; Terraform can't see a change, so a `*_wo_version` companion is bumped to resend. Variables that carry them should be `ephemeral = true` | VERIFIED + DOCUMENTED | beta_vault_credential.md, beta_deployment.md (`authorization_token_wo`); behavior page "Write-only arguments" |
| F17 | Agents refer to credentials **by reference**: a deployment lists `vault_ids`; a vault credential is matched to an MCP server by URL; tokens belong in a vault, never in the MCP URL (state holds every agent's MCP URLs) | DOCUMENTED | docs/index.md "Security"; behavior page |
| F18 | An `ant apply` vault file has only `display_name` and `metadata`; the secret values go in through another path | DOCUMENTED | apply page "Grow it into a project" |

### 1.6 Prior art, only what informs Ducter

| Pattern | What it does | What Ducter takes | Tag |
|---|---|---|---|
| Kubernetes spec / status | "you have to set [spec] when you create the object … its desired state"; status "is supplied and updated by the Kubernetes system"; the control plane "continually and actively manages every object's actual state to match the desired state" | The split: **the file is spec, the Log is status**. Reconcile on every wake, not once | DOCUMENTED, `kubernetes.io/docs/concepts/overview/working-with-objects/` |
| Renovate config in repo plus the **Dependency Dashboard** | Config lives in the repo; Renovate keeps one issue in the repo with "an overview of the status of all pending updates", and ticking a checkbox triggers an action | Status written back where the team already looks, as one maintained thing instead of a stream of comments | DOCUMENTED, `docs.renovatebot.com/key-concepts/dashboard/` |
| GitHub Actions workflow files | A YAML file on the default branch is the definition; scheduled runs read the default branch's copy; `concurrency` groups give one run at a time | "Merged to the default branch" is the apply. No separate apply command | INFERRED from long use; not re-read this session |
| GitHub commit statuses vs check runs | Check runs: "Write permission … is only available to GitHub Apps"; "OAuth apps and authenticated users are not able to create them". Commit statuses: "Users with push access … can create commit statuses for a given SHA", `context` label, ≤ 1000 per SHA and context | A Ducter home signed in with the person's `gh` can write a **commit status** on a held PR, not a check run, without a GitHub App | VERIFIED (page read), `docs.github.com/en/rest/checks/runs`, `…/rest/commits/statuses` |

## 2. Ducter today (VERIFIED in code at `origin/main` 9023dce, 2026-12-04)

### 2.1 Where a Keep's definition lives

It is split across **three stores**, all inside one home's `<dataDir>` (default `~/.ducter`):

| Part | Where | File |
|---|---|---|
| The Keep: `title`, `said` (the person's words), `wakes`, `until`/`end`, `speaks`, `limits`, `run`, `life`, `pr`, `bell` (on/off only), `next`/`now` | `keep` snapshots on stream `keep:<id>` in the Log, latest wins | `packages/protocol/src/keeps.ts` `KeepBody`; `packages/core/src/keeps.ts` |
| The mechanism it runs on (`KeepFrom`) | a routine: `routine` snapshot in the Log (`brief`, `trigger`, `place`, `harness`, `model`, `effect`, `reports`, `budget`); a loop: `task_loop` on the task's stream (`everyMs`, `look`, `until`); a **helper**: `helpers.json` (`about`, `brief`, `agentId`, `daily`, Bridge `link`) | `packages/protocol/src/index.ts` `RoutineBody`, `TaskLoopBody`; `packages/protocol/src/helpers.ts` `Helper`; `packages/core/src/helpers.ts` (`HELPERS_FILE`) |
| Its doorbell token | `<dataDir>/doorbells.json` (0600, a hash), never the Log | `packages/core/src/keeps.ts` (`BELL_FILE`), `design/standing-work.md` D620 |

The Log is SQLite at `<dataDir>/ducter.db` (`packages/core/src/core.ts:744`, `packages/core/src/log.ts`).

### 2.2 Where its runtime state lives

All of it is in the same Log: `keep_round` (a round's line), `keep_edit` (a change and who made
it), `keep_ring`, `routine_run`, `waiter` (the looks on CI and reviews), `handoff` (D609: given →
taken → done/returned/declined), the tasks' `task_state` and `report`s, and the asks in decisions
(`packages/protocol/src/index.ts:868–953`). This is the right home for runtime state: append-only,
replayable, and it moves with the Log (`design/move.md` §2).

### 2.3 The PR Babysitter as a Keep today

From hel's shape (`packages/core/test/fixtures/keeps-old.ts`) and D507/D511:

- **Mechanism:** a helper in `helpers.json`, `id: nowledge-mem-pr-babysitter`, Mem identity
  `ducter-helper-nowledge-mem-pr-babysitter`, one Bridge connection `…-on-hel`.
- **Definition, as words:** `about` (the author's sentence: a Codex loop agent in Bridge, fix CI
  and review comments until mergeable, reply over Bridge) and `brief` ("Each PR you are handed: fix
  CI and review comments, push, follow until it can merge. Never merge it yourself. Ask before
  commenting /test where others see it.").
- **The Keep:** `from: {kind: helper}`, `run: perItem`, `wakes: [arrives, changes]`, no `until`
  (each item ends at "can merge"), `made: "helpers.json"` (migrated), the daily cap
  (`Helper.daily`, 1–30) and `where`/`agent` set through `keeps.change`.
- **Its items:** one task per handed PR (`helperItems`), each with D508's PR standing.
- **Changed by:** the page's rows (D533), the person's words through `keep_change` (D540's three
  scopes: `next_round`, `also`, `until`), and `hand` (D598). All of them go through
  `keeps.change(id, c, { by })`, one checked path.

### 2.4 What a teammate can see or review

**Nothing of the definition.** The brief, the rules and the person's words are in the author's Log
and `helpers.json`. A teammate sees only effects: the commits and comments a babysitter task makes
on a PR, and the helper's identity card in Nowledge Mem (its name and card text, D494). A teammate's
agent can hand it work over Bridge, and D609 now answers that agent (taken, done, returned). But no
teammate can read *what it is told to do*, propose a change, or see what it holds now. The page
(`apps/web/src/keep.tsx`) is the author's alone.

### 2.5 What `ducter move` does

Everything goes with it (`design/move.md` §2): the Log (Keeps, rounds, routines, hand-offs) moves as
a snapshot, `helpers.json` moves, and each helper's Bridge connection is **handed over** one at a
time (connect new, revoke old, D324's step). During the freeze, "routines, tasks in rounds, waits and
Keeps hold", and a doorbell answers "moving" (§5 step 3). So a Keep survives a move, but only as part
of the whole home. It can't move on its own to another home.

### 2.6 Two homes or a team sharing one

Ducter has no such mechanism today:

- **Two homes, one helper:** a Bridge identity has one connection per home, and D324 found two
  homes reading one mailbox to be a bug ("whoever reads first takes a message"). One helper
  identity effectively has **one live home**, which already works like a lease, but only for
  Keeps with an address.
- **A teammate's Ducter** would have to re-create the Keep by talking. The result is a second,
  diverging copy, and nothing stops both from fixing the same PR.
- D609's hand-off key (`from + to + item.ref`) dedupes hand-offs *into* one home, not work across
  homes.

### 2.7 Design text that already points this way

Principle 14 (body selection) says: "A rules file is optional", and `design/focus-window.md`:
"Power users: an optional rules file with the same schema. Conversation and file are two views of
one rule set." The same idea, applied to Keeps, is this note's recommendation.

## 3. Design

### 3.1 First principles

The author's discomfort has three parts:

1. **The definition is private and unversioned.** It sits in one home's Log as the last snapshot,
   with `keep_edit` lines as its history. Nobody else can review it.
2. **The definition and the running state are the same object.** You can't diff "what it should
   do" without also seeing everything it did.
3. **There is no owner beyond the home.** Two homes can't share one Keep, and nothing in the repo
   says who keeps it.

Infrastructure as code fixes the same three things for servers: the spec lives in a reviewed file,
status is the system's, and one reconciler owns the gap between them. What Ducter must keep is
everything that made Keeps good:

- the person's words read first every round (D593);
- change by talking (D533/D540);
- silence as success;
- D61's floor;
- zero concepts for the consumer.

So the file has to be **optional**, **a second view of the same Keep** (principle 14's phrase), and
**the spec only**. Runtime state never goes into a file.

### 3.2 The split: what is spec, what is state

Every existing field sorts cleanly into one of two groups:

| Spec (the file; reviewed; versioned in git) | State (the Log; this home's) |
|---|---|
| `title`, the person's words (`said`, as the body), `run`, `wakes` (rhythm, clock, address, watched facts), `until`/end, `speaks`, `limits` (cap a day, a month's budget), `effect` (read only / drafts / local writes), `agent`, `where`, the brief each round or item gets, the repos in scope, the **keeper** (which home runs it) | `life` (on/paused/stopped/done), `pausedUntil`, `next`/`now` (this round's ask), `met`, `stall`, rounds, items, asks, hand-offs, waits, cursors, the doorbell token, the Bridge connection |

The split lines up with D540's three scopes:

- **"This round only"** (`next_round`) and the **gestures** (pause, resume, run now) are state, so
  they stay instant and need no review.
- **"From now on"** (`also`) and **"when it all ends"** (`until`) change the spec.

D540 already drew this line for its own reasons.

### 3.3 The file

**Format: Markdown with front matter**, the same shape as `ant apply`'s deployment and agent files
(F3):

- the front matter holds the structured rules;
- the prose is **the person's words**, `said`, which every round reads first (D593).

It reads well in a PR diff, needs no new language, and the part that matters most (what the person
wants) is plain prose that a teammate can review.

**Place:** `.ducter/keeps/<name>.md` in a repository the team owns. The default is the repo it
watches; for a babysitter across several repos (hel's handles mem and mem-backbone), any one of them
or a team ops repo. **The file's place on the default branch is its identity.** Merged to the
default branch is the apply. This is GitHub Actions' rule, so there is no `apply` command to learn.
Renaming the file declares a new Keep, as in F9.

**The sketch, built from the real fields** (`KeepBody`, `Helper`, `RoutineBody`, `KeepChange`):

```markdown
---
# .ducter/keeps/pr-babysitter.md — read by Ducter; the prose below is what it is told first, every round.
ducter: keep/1
title: Nowledge Mem PR Babysitter        # KeepBody.title (≤ 48)
keeper: hel                              # the home that runs it (a home's name); others show it, never run it
run: per-item                            # KeepRun: same | fresh | per-item
wakes:
  - arrives:                             # KeepWake arrives: work handed to its address
      address: Nowledge Mem PR Babysitter   # its Bridge name (Helper.name → Mem identity); D609 hand-offs land here
  - changes: held-prs                    # KeepWake changes: each held PR's CI, reviews, commits (D483/D496 looks)
item-until: can-merge                    # each held PR leaves at "can merge" (D507/D508); the Keep itself has no end
speaks: When a PR can merge, or when I'm needed.   # KeepBody.speaks (≤ 200)
limits:
  a-day: 10                              # Helper.daily, KEEP_CAP_MIN..KEEP_CAP_MAX (1–30)
  month-tokens: 20M                      # RoutineBody.budget.monthTokens (D650's default)
effect: drafts-and-own-branches          # what a round may do without a Go; never past D61's floor
agent: codex                             # KeepChange.agent: a harness id, or auto
where: auto                              # KeepChange.where: a computer of the keeper's home, or auto
repos: [nowledge-co/mem, nowledge-co/mem-backbone]   # scope: PRs outside these are declined (D609 declined)
needs:                                   # references only; values never appear in this file
  github: the keeper's gh sign-in        # D272 `ducter git login`
---

Each PR you are handed: fix CI and review comments, push, follow until it can merge.
Never merge it yourself. Ask before commenting /test where others see it.
```

The schema has **no field that takes a secret value**. `needs` names a sign-in or a key the
keeper's home already has (`keys.env` names, account connections, the `gh` login). A file with an
unknown field is refused whole, and the last good version keeps running. The doorbell is `bell: on`
at most; its URL is revealed on the keeper's page, never written back.

### 3.4 Reconcile: the file is the desired state

The keeper home binds the Keep to the file. The Keep gets one new field: `spec: { repo, path, sha }`,
the blob it last applied.

1. **When it reads.** At every wake, and on a cheap look every 10 minutes:
   - `gh api repos/{repo}/contents/{path}` on the default branch, comparing the blob `sha`;
   - a push to the default branch can ring the Keep's doorbell (D620) to make it now.

   The home reads through GitHub, so a server home with no checkout of that repo works too.
2. **When the blob changed:** parse it, validate it (code checks shape and ranges: the same checks
   `keeps.change` already runs), turn the difference into a `KeepChange`, and apply it through
   **the one existing path**, `keeps.change(id, c, { by: "file" })`. It stands among the rounds as a
   `keep_edit` line naming the commit: **按 abc1234 的文件改了：每天最多 10 个 → 15 个 / Changed by the
   file at abc1234: 10 a day → 15**. No new mechanism. Undo on that line becomes "revert the commit",
   offered as a PR.
3. **Widening needs the keeper's Go.** A change that widens what it may do needs one Go on the
   keeper's home before it applies: a higher `effect`, more budget, a new repo, a new address, or a
   new outward act. A change that narrows applies at once.

   This is the one place where a file differs from talking. Anyone who can merge to that repo can
   edit the prose the agents obey, so merge rights must never become a way around D61. The ask
   names the commit and its author.
4. **A broken file** (bad front matter, a field out of range): the Keep keeps running on the last
   good blob. One ask in 待你处理 names the line, and the page says **文件有错，还在按 abc1234 的做**.
5. **The file is deleted** on the default branch: the Keep **stops** (not paused) with one line
   naming the commit. Ducter never deletes a resource on a missing file without saying so (F9 warns
   and waits for `--prune`). A Keep ending is quiet and reversible, so Ducter stops and says it.

### 3.5 Drift: when the person changes a file-backed Keep by talking

| What the person does | Scope | What happens |
|---|---|---|
| Pause, resume, run now, "这一轮先看 #551" | state | At once, as today. The file says nothing about them |
| "以后只发 /lgtm", a new rhythm, a new cap, a new end | spec | The partner says the rule lives in the file and **drafts the change as a PR** (a small task on that repo: the edit, a one-line description quoting the person's words). One Go opens it. It applies when it merges, through §3.4 |
| Edits a rule row on the Keep's page (D533) | spec | The same: the row's control writes a draft, and **照这样改** becomes **开 PR 改文件 / Open a PR to change the file** |
| Stop (结束看守) | state, but the file still declares it | It stops on this home at once: the person's control beats the file. The page says **文件里还在** once, with one offer: a PR that deletes the file |

**Who wins: the file, always, at the next read.** Ducter applies no talked spec change locally, so
the home and the file never diverge. This is `ant apply`'s strict answer (F9) without its
"refusing to apply" step.

The cost is that a rule change by talking now takes a merge instead of a second. For the author's
own repo that is a PR he can merge from the phone. A home with a standing go to merge its own spec
PRs (D413's pattern) closes the gap for a solo owner.

### 3.6 Export and adopt

- **Export.** `ducter keep export <keep>` prints the file for an existing Keep. It is built from the
  `KeepBody` plus its mechanism's record (§2.1), with the person's words as the body. The partner
  does the same when asked ("把它写进仓库"), as a task that opens the PR. Nothing binds until it
  merges.
- **Adopt.** `ducter keep adopt <owner/repo> <path>`, or the partner on "照看 .ducter/keeps/x.md",
  binds an existing Keep, matched by its title or the address it names, or makes a new one. The
  first adoption is a Go with the whole rule set shown, as D114's card was. For an exported
  Keep, export then merge then adopt is one flow: the partner offers to adopt when the export PR
  merges.
- **No lockfile in the repo.** `ant apply` commits IDs (F8) because the API is the only state. In
  Ducter the IDs and hashes are this home's runtime state, so the binding lives in the Log. A
  teammate's home that reads the same file has its own, empty binding.

### 3.7 Who keeps it: one keeper, named in the file

For many repos, many Keeps and a team, the file says **`keeper:`**: the home that runs it.

- **On the keeper home**, the Keep runs.
- **On any other home** that reads the file (a teammate's Ducter on the same repo), it is shown
  read-only on Tasks: **由 {keeper} 看守 / Kept by {keeper}**, with its live status from §3.8.
  It never runs.
- **Failover** is a one-line PR that changes `keeper`. That is explicit, reviewed and
  conflict-free, and needs no lease protocol.

Hand-offs need nothing new. A teammate's agent hands work to the Babysitter's Bridge address, and
D609's record and D324's one-connection rule already mean that only the keeper home's connection
takes it.

**A lease, later and only if needed:** D324's one connection per Bridge identity already *is* a
lease for Keeps with an address. Taking over means connecting, which revokes the old home's
connection. For Keeps without an address, a lease would need a shared store (Mem, which is "one Mem
everywhere"). That is worth building only when a team runs several Ducter servers that should fail
over without a human.

### 3.8 Transparency: status written back where the team looks

A teammate needs three things, and the PR Babysitter can give each one through `gh` with the
keeper's own sign-in (no GitHub App, §1.6):

1. **On each held PR**, one **commit status** on its head SHA, context `ducter/{keep name}`:
   - `pending` with **接手了 · 在修 CI** (or the item's D508 standing in one short line);
   - `success` with **能合并了，等人合并**;
   - `error` when the Keep has stopped holding it.

   Checks are already where a reviewer looks, the status re-posts only when the standing changes,
   and it never sends a notification the way a comment does.
2. **For the whole Keep**, optionally, one maintained issue (Renovate's Dependency Dashboard
   pattern): what it holds, what waits for a person (without the person's private asks), the last
   ten rounds' lines, and a link to the file. It is edited in place and never re-posted.
3. **The file itself**, the spec anyone can read.

Writing a status or editing the dashboard issue is an outward act on a shared repo, so D61 applies.
The first time, the keeper's Go covers "this Keep writes its status on the PRs it holds", as a
standing go (D413), named once.

### 3.9 No extra tool and no state file; `plan` earns a place, `apply` doesn't

**The author's call (2026-12-04): no Terraform, it is too heavy.** The provider is prior art for four
ideas only: resources, desired state, plan and drift. What this design keeps of each, natively:

| Idea | In Terraform / `ant apply` | In Ducter |
|---|---|---|
| Resource | a block or a file per object | one spec file per Keep, `.ducter/keeps/<name>.md` |
| Desired state | the configuration | the file on the default branch |
| State | `terraform.tfstate` / a committed `claude-lock.json` (F4, F8) | **none of its own.** The binding (`spec: {repo, path, sha}`) is a field on the Keep's snapshot in the Log the home already keeps; nothing is written to the repo or to a new file |
| Plan | `terraform plan`, `ant apply --dry-run` | the home reads the proposed file and says what would change (below) |
| Apply | `terraform apply`, `ant apply --yes` in CI | **the merge.** The keeper home reads the default branch at its next wake |
| Drift | re-plan to the config (F6) / refuse until `--force` (F9) | the file wins at the next read; talk drafts a PR (§3.5) |

**No extra tool.** Ducter reads the file itself, through the `gh` sign-in the home already has
(D272). Nothing runs in CI, and nothing needs to reach the home from outside.

**`ducter apply` doesn't earn its place.** It would only duplicate the merge, and it would open a
second way to change a Keep that skips review. Leaving it out is the point.

**A plan does earn its place**, because a reviewer must see what a merge will do before it does it.
That is the one thing a bare file can't show: which fields change, whether anything widens (and
will ask the keeper's Go), whether the file is valid. Two forms, no new tool:

1. **On the spec PR itself.** The keeper home already watches the file. When an open PR touches a
   `.ducter/keeps/` file it keeps, the home reads the PR's version and posts the plan as **one
   comment, edited in place** on later pushes. The comment lists:
   - each change, as the page would say it (**每天最多 10 个 → 15 个**);
   - **合并后要你点一下 / will ask the keeper's Go** on a widening;
   - **文件有错：第 7 行** on a broken file.

   This is `ant apply --dry-run` on PRs (F10) without a CI job. Writing the comment is an outward
   act on a shared repo, covered by the same standing go as §3.8's status.
2. **`ducter plan <file>`** (or the partner, "这份文件合进去会怎样？") for whoever writes the file.
   It reads a local file and prints the same plan, read-only. It is the same code as (1); the
   command is only worth adding once people write these files by hand, so it is phase 2, not
   phase 1.

**Rejected:** a real Terraform provider for Ducter, by the author's call (too heavy). It would also
need the home's API reachable from CI and keep a second copy of state (F4) next to the Log.

### 3.10 Where Managed Agents fits

The fit is **partial, and only for clock-driven Keeps**:

| Ducter | Managed Agents | Fit |
|---|---|---|
| A Keep `run: fresh` with `wakes: at` (a routine) | a deployment with `schedule.cron` | Good: `said` maps to the `initial_events` user message, `limits.month-tokens` to `budget` per run, `needs` to `vault_ids` |
| A Keep's judged end (`until`, D650) | `user_define_outcome` with a rubric and `max_iterations` | Partial: that is per session, while a Keep's end spans rounds |
| Rounds' notes | a mounted memory store | Good |
| `arrives`, `changes` wakes, held items, asks, hand-offs | nothing (F11: cron and manual only) | None |
| Local `gh`, the person's subscriptions, their computers | a cloud or self-hosted environment with vault credentials | Different body; principle 17 says subscriptions run only through the person's own binaries |

So a spec could later carry `runtime: managed-agents` for a routine-shaped Keep, and the keeper
home would create a deployment through the API instead of running rounds itself. It would be one
more "body" under principle 15. The PR Babysitter can't move there: it wakes on arrivals and
watched PRs. **Don't shape the file around Managed Agents.** Keep field names close enough
(`schedule`/`budget`/`initial message as prose`) that an exporter is a mapping, not a rewrite.

### 3.11 User first

| Who | The moment | Before → after (D36) | How it starts |
|---|---|---|---|
| **H**, the author | His team relies on the PR Babysitter and the review loop; a teammate asks "what is it told to do?" or wants it to also take mem-backbone PRs | 不放心, and opaque to others: the rules live in his home, and a teammate can only ask him. → 放心: the rules are a reviewed file in the team's repo; 好用: a teammate opens a PR to change it; 顺滑: he still talks to change it, and the partner drafts the PR; 惊喜: each held PR shows `ducter/pr-babysitter: 能合并了` in its checks | One sentence to the partner, "把 Babysitter 写进 nowledge-co/mem", or `ducter keep export`. After the merge the partner offers to adopt it: one Go |
| **C**, the consumer | Watching a fare | Nothing changes. Their Keeps never have a file, the page never mentions one, and no word is added to their screens | Never |
| **F**, the fresh user | — | Nothing changes | Never, unless a teammate's repo has a `.ducter/keeps/` file. Then the Keep appears as **由 {keeper} 看守**, read-only, which explains itself |

North star: 好用 (one sentence or one command), 顺滑 (talking still works), 赏心悦目 (the file reads
like the page: words first), 放心 (reviewed and versioned, widening behind a Go), 惊喜 (status on
the PR).

### 3.12 Against the principles

| Principle | Holds? | Note |
|---|---|---|
| **1. The Log is the truth** | **Needs a change** | Today the Log is the truth of everything. With a file, the Log stays the truth of what *happened*, and a bound Keep's *wanted* state is the file. Proposed wording: "The Log is the truth of what happened; a standing work's rules may be declared in a reviewed file, and then that file is the truth of what is wanted" |
| 14. Conversation and file are two views of one rule set | Holds, and it is the precedent | This note applies it to Keeps |
| 16. Waits are code | Holds | Reading the blob is a code wait; only the prose is read by the model |
| 17. Config stays the user's | Holds | The file lives in the person's or the team's repo |
| 18. Scope the credentials, gate the effects | Holds | Secrets by reference only; a merged widening still needs the keeper's Go |
| 19. Compute sleeps; state doesn't | Holds | The keeper home holds the state; the file is only read |
| 20. Simple surface | Holds | Invisible unless asked for |
| **21. Model judges, code guards** | Holds | Code parses and checks the file. The model reads the prose as it reads `said` today, and judges which scope a talked change has (D540) |
| D61's floor | Holds, deliberately | A file can narrow and can't widen without the keeper's Go (§3.4 step 3) |

## 4. Recommendation

**A Keep may be declared in a Markdown file in the team's repo (`.ducter/keeps/<name>.md`): front
matter for the rules, prose for the person's words. Merged to the default branch is the apply; the
keeper home named in the file reconciles it at every wake through the existing `keeps.change` path;
runtime state stays in the Log; a talked rule change becomes a drafted PR; widening needs the
keeper's Go. No extra tool and no state file of its own (Ducter reads the file through the home's
`gh`; the binding is a field in the Log); no `ducter apply` (the merge is the apply); the plan comes
as one comment the keeper home keeps on the spec PR, and later as a read-only `ducter plan <file>`.**

- **Main tradeoff:** a rule change by talking now waits for a merge on a bound Keep. Immediacy is
  traded for reviewability. Gestures and this-round asks stay instant, and unbound Keeps (every
  consumer's) are unchanged.
- **Alternative:** two-way sync, where talking applies at once locally and Ducter opens a PR to
  catch the file up. It is smoother in the moment. But the home and the file diverge until the
  merge, and a rejected PR leaves the home running rules nobody approved. That is the exact opacity
  the author wants removed, so it is not recommended.
- **Rejected:** Terraform (a provider for Ducter, or Terraform as the runner), by the author's call:
  too heavy. Its ideas (resources, desired state, plan, drift) are kept natively (§3.9).

## 5. Phased plan

### Phase 1: the author's PR Babysitter becomes a reviewed file

The smallest complete loop:

1. **The schema** in `packages/protocol/src/keep-spec.ts`: parse and validate `keep/1` (the fields
   in §3.3). Unknown fields are refused, and ranges are the ones `keeps.change` already checks.
   Fixture: hel's babysitter from `keeps-old.ts`.
2. **`ducter keep export <keep>`** prints the file from the Keep and its helper record. The author
   commits it to `nowledge-co/mem` through a normal PR.
3. **`ducter keep adopt <repo> <path>`** binds it on the keeper home: `KeepBody.spec = { repo,
   path, sha }`, shown first as a Go with the rules.
4. **Reconcile one way:** a blob check at each wake and every 10 minutes.
   - A change becomes a `KeepChange` through `keeps.change(by: "file")`, with a `keep_edit` line
     naming the commit.
   - A widening is an ask.
   - A broken file keeps the last good blob, with one ask.
   - A deleted file stops the Keep with a line.
5. **Talk on a bound Keep:** `keep_change` with `also`, `until` or a rule returns the rule-lives-in-
   the-file answer, and the partner offers to draft the PR. Gestures and `next_round` are unchanged.
   This is a partner-tool description change, so the D175 eval is owed.
6. **The page** shows one fact: **写在 nowledge-co/mem · .ducter/keeps/pr-babysitter.md · abc1234**,
   which opens the file on GitHub.

Tests use a fake `gh` (blob sha and contents), the fake clock, and the D533 change tests run with
`by: "file"`.

### Later phases

2. **The plan and the status on GitHub**, behind one standing go named once:
   - the plan as one comment, edited in place, on any PR that touches a kept file (§3.9);
   - a commit status per held PR (context `ducter/<name>`);
   - `ducter plan <file>`, read-only, the same code;
   - optionally, the dashboard issue.
3. **Keeper and read-only views:** the `keeper:` field enforced. Another home that knows the repo
   shows the Keep as **由 {keeper} 看守** with its status, and failover is a PR. The partner drafts
   spec PRs for page edits too (D533 rows).
4. **Discovery:** a home scans `.ducter/keeps/` in the projects it knows (`projects.json`, the to-do
   sources' repos) and offers adoption for files naming it as keeper, as an offer, never an
   interruption.
5. **Other Keep shapes:** routines (`run: fresh`, `wakes: at`) and loops (`run: same`) exported and
   adopted the same way. Ring on push through the doorbell for instant applies.
6. **If a team asks:** a lease through the Bridge connection for address Keeps; `runtime:
   managed-agents` for clock-driven Keeps. (A Terraform provider is out, by the author's call.)

## Implications for Ducter

- The **spec/state split already exists in the code**. `keeps.change` is the one checked path, D540's
  scopes sort talk into spec and state, and the Log already holds all runtime state. A file is one
  more caller of `keeps.change` (`by: "file"`), not a new engine.
- **No Terraform, by the author's call.** Its ideas carry over natively: a file per Keep (resource),
  the default branch (desired state), a comment on the spec PR (plan), the merge (apply), the file
  winning at the next read (drift). The shape to copy is `ant apply`'s Markdown with front matter,
  without its committed lockfile, because Ducter's state is the Log. No new tool and no state file.
- **Principle 1 needs one sentence** if this is decided: the file is the truth of what is wanted for
  a bound Keep.
- **D61 needs one explicit rule** if this is decided: merged file changes can narrow freely and
  widen only with the keeper's Go, because merge rights to a team repo must not become a way to
  grant a person's agents new powers.
- **A teammate's visibility comes from GitHub**, not from Ducter's pages: the file, a commit
  status per held PR (possible with the person's `gh` sign-in; check runs need a GitHub App), and
  optionally one dashboard issue.
- **Managed Agents is a possible later body** for clock-driven Keeps only (cron and manual triggers;
  F11). The Babysitter's arrivals and watched PRs have no counterpart there.

## Summary

Anthropic shipped an official Terraform provider (`anthropics/anthropic` 0.1.0, public beta,
2026-12-03). It covers agents, environments, skills, vaults and credentials (write-only secrets),
memory stores, and **deployments**, which are cron-scheduled runs with per-run budgets and pause on
unrecoverable errors. Next to it, `ant apply` manages the same resources from **Markdown/YAML files
in a repo** with a committed lockfile, and it refuses to apply over an edit made in the Console.

Ducter's Keeps today keep their definition and their state together in one home's Log (plus
`helpers.json`), so teammates can't read, review or share them.

The recommendation is an optional `.ducter/keeps/<name>.md`:
- front matter holds the rules and the prose holds the person's words;
- the keeper named in the file reconciles it at every wake through the existing change path;
- runtime state stays in the Log;
- a talked rule change becomes a drafted PR, and widening needs a Go;
- status goes back to the PRs as commit statuses.

There is no extra tool, no state file and no `apply` command: the merge applies the file, and the
plan is a comment on the spec PR. Terraform is rejected by the author's call (too heavy) and serves
only as prior art.

Phase 1 is export, adopt, one-way reconcile and talk→PR for the author's PR Babysitter. Leases and
a Managed Agents runtime stay later options over the same schema.
