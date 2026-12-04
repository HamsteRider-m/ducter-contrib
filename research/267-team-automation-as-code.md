# 267. Team automation as code: one repository, a Ducter for each teammate (2026-12-04)

> **Research for the author's call; no decision is written.** The question (the author, zh):
> 「如果我们团队多个人都有自己的 ducter，这个仓库里的 iaac 怎么设计？」 The author wants all of the
> team's agentic automation (his PR babysitter, a daily research digest, a marketing scout) kept in
> the team's repository and applied with an explicit, `ant apply`-style command through the ducter
> CLI, not Terraform. The working proposal, not decided:
>
> - `.ducter/` holds one Markdown file with front matter per automation;
> - a committed `ducter-lock.json`;
> - `ducter apply --dry-run | --yes | --force | --prune`;
> - fields `keeper` (which home runs it), `owner` (whose Go), `asks-also`, `partner` (who speaks and
>   remembers), `hands-to` (chaining through D609 hand-offs);
> - `ducter … try`, one round with effects off;
> - one person per Ducter deployment stays the rule: no multi-user.
>
> This note builds on research/266 and D829 (a Keep's rules in a repository file, `keep/1`, read one
> way by the keeper home). Facts about `ant apply` (its lockfile, `--dry-run`, `--force`, `--prune`)
> are cited from research/266 §1 as F8–F10. Ducter facts were read in this tree (`origin/main`
> a01b6e4, 2026-12-04). Labels: **VERIFIED** (read in code or a design note today), **DOCUMENTED**
> (a vendor page or a design note says so), **INFERRED** (judgment).

## 0. The answer in one screen

- **Each file names one keeper, a person and their home: `keeper: wey-gu/hel`.** Only that home
  ever runs it. Every other teammate's Ducter that reads the repository shows it as someone else's
  and never applies it. Two homes can't both claim one file, because the claim is one line in a
  reviewed file and git serializes it.
- **There is no separate `owner`.** In a one-person deployment, the person of the keeper home is
  the only one whose Go can widen what that home's own sign-ins do (D61). Review rights for teammates
  come from the repository (pull requests, optionally CODEOWNERS), not from a field.
- **No committed lockfile, but an explicit `ducter apply`.** The file is the spec; the keeper's Log is
  the state (D829). What a lock would share with the team, "which home keeps this, and at which
  commit", the keeper writes back as a **commit status** on the file's last commit. No home ever
  pushes a commit, and nothing merges into a lock.
- **Narrowing flows on merge; everything that widens or starts waits for the keeper.** A merged change
  that only narrows applies at the keeper's next look (D829). A new file, a widening, or a takeover
  waits for `ducter apply` on the keeper home, or the keeper's tap in Ducter. `--yes` never stands in
  for that tap on a widening.
- **Plan anything, try anything with effects off, apply only what is merged.**
- **Teammates see team automation through GitHub** (the file, the plan, commit statuses), not
  through their own Ducter. A fresh user never meets any of this unless they open `.ducter/`.
- **Chaining across homes is a hand-off to an address** (D609) in a shared Mem Space. It needs one
  new guard, a hop budget, so two teams' automations can't feed each other forever.

## 1. Who, and what they feel (User first)

| Who | The moment | Before → after (D36) | How it starts |
|---|---|---|---|
| **H**, the author | His PR babysitter runs on hel; a teammate asks what it is told to do, or wants it to take release branches too; hel goes down at night | 不放心 and opaque: the rules live in his Log; a teammate can only ask him; when hel is down, handed PRs vanish until someone notices. → 放心: the rules are a reviewed file; every change names its commit and its author; nothing wider runs without his own tap. 好用: one command exports everything, one applies it | `ducter keep export --all`, a pull request, `ducter apply` |
| **H′**, a teammate with their own Ducter | Wants to stop the babysitter commenting `/test` on their PRs, or runs the marketing scout themselves | 找不到: no idea what runs or who owns it. → 好用: `.ducter/` lists everything with its keeper; a PR changes it; the plan on the PR says what the merge will do and whose Go it needs. 惊喜: their PRs carry `ducter/pr-babysitter: 能合并了` in the checks | Opening `.ducter/keeps/`, or `ducter apply --dry-run` |
| **C**, the consumer | — | Nothing changes: their Keeps have no file | Never |
| **F**, the fresh user | Joins a team that uses this | Nothing on their screens. If a file one day names them as keeper, their Ducter offers it once, as an offer | Never, unless named |

The first two can also be one person: the author on two homes (his Mac and hel). The design must
work for that too (§2.2).

## 2. Ownership and placement

### 2.1 Who decides, and who runs

Ducter's rule that one person owns a deployment answers most of this. A home acts with its person's
sign-ins: their `gh`, their agent subscriptions, their Mem identity (principle 17). So:

- **The keeper home runs the file**, and its person is the only one whose Go can widen it. A Go
  from anyone else would authorize effects made with credentials that aren't theirs. That is the
  line D61 holds and research/266 §3.4 restated for files: merge rights never approve a widening.
- **An `owner` field that names someone other than the keeper's person would be a Go nobody can
  give.** The owner's Ducter is another deployment, and its tap can't authorize hel's credentials.
  So the proposal's `owner` folds into `keeper`. What a team means by "owner" (who must review
  changes) is a repository fact, and GitHub already has one: CODEOWNERS (§4.2).
- **`asks-also`** (someone else who answers the Keep's asks) has the same problem for widenings. For
  ordinary asks (a review the babysitter wants a human's word on), a teammate's word already reaches
  a helper as Bridge mail (D609), and the keeper's Ducter treats it as input, never as a Go. The field
  adds nothing in phase 1.

### 2.2 Named by person, by home, or by role?

| Naming | Example | For | Against |
|---|---|---|---|
| A home only | `keeper: hel` | Short; D829's field as built | Home names aren't unique across a team (two `mac`s); says nothing about whose Go |
| A person only | `keeper: wey-gu` | Matches GitHub, CODEOWNERS and the Go | A person with two homes: which one runs it? |
| **A person and a home** | `keeper: wey-gu/hel` | Unique; says whose Go and where; the home checks both itself (`gh api user` for the login, its own name for the home) | Longer; changes when a home is renamed |
| A role | `keeper: on-call` | Survives people | Needs a roster file mapping roles to people; the Go still lands on one person; a rotation silently changes whose credentials act |

**Recommendation: a person and a home, `<github-login>/<home>`.** A bare login is accepted and
means "that person's one home". If a second home of the same login reads a file already kept
elsewhere, it sees the first home's status (§5.1) and refuses. Roles are left for later; a team that
wants on-call uses the alternative in §8.

A home checks itself against the file in code, with no judgment involved: the file's login is the
login its own `gh` is signed in as, and the file's home is its own name (the one D324 puts in its
Bridge connection name). `ducter move` keeps the Log and the name (VERIFIED in `design/move.md` §2
for the Log; the name following is INFERRED), so a move needs no edit.

### 2.3 The cases

| Case | What happens | Why |
|---|---|---|
| **A teammate's home reads a file not addressed to it** | `ducter apply` lists it as **someone else's (kept by wey-gu/hel)** and never applies it. There is no flag that overrides this, `--force` included. The teammate's Tasks show nothing | Their credentials and their Go can't run someone else's automation; their screens stay calm |
| **A file names a home whose person never agreed** | Nothing runs. That home's Ducter offers it once (**nowledge-co/mem 里有一份写着由你看守的：「Release notes」。要接吗？ / nowledge-co/mem has one that names you as keeper: "Release notes". Take it?**) and binds only on its person's yes | Naming someone is a proposal to them, never an assignment |
| **Two homes both claim one file** | Impossible through the file: `keeper` is one line, and git merges one value. Two homes of one login: the second refuses while the first's status says it keeps it | The claim is reviewed and serialized by git; no lock protocol |
| **The keeper changes in a merged PR** (failover, hand-over) | The old keeper keeps running until the new keeper applies, then ends its copy with one line. For an address Keep, the new keeper's apply takes the address the D324 way (connect here, then revoke there), so there is never a moment with two readers or none | No gap, no double run beyond one look (≤ 10 min) |
| **The keeper is offline** | Nothing runs it. Senders find out through their own hand-off records (D609: unclaimed after 10 minutes, said once to the sender). Failover is a one-line PR plus `ducter apply` on the new keeper (§7.4) | Explicit and reviewed; a lease is later (§2.4) |
| **The keeper leaves the team** | Their `gh` loses the repository. A read that fails while still signed in (404/403 for more than 24 h) **pauses** the Keep with one ask to its person. The team reassigns by PR. The departed person's Log keeps its own rounds | D829's rule that "a lost sign-in is never a deleted file" holds; a lost repository is a pause, never silent running |

### 2.4 A lease through Bridge?

For a Keep with an address, D324 already is a lease: a Mem identity has one live connection, and
taking it ("Receive here instead") revokes the old one, so only one home ever takes its work. For a
clock Keep (the daily digest), a lease would need a shared store both homes trust and a heartbeat.
Mem could hold it (one Mem everywhere, per person; a team Space across people), but that is a Mem
feature Ducter doesn't have yet, and a double run of a daily digest is noisy, not harmful, as long as
its outward acts still pass D61. **No automatic failover in phase 1; a lease only when a team runs
several always-on homes that should fail over without a person.**

One real gap: **the address belongs to someone's Mem.** A helper's Bridge identity is enrolled in
its keeper's Mem account today. If that person leaves, the team can't move the address, because the
new keeper's Mem can't connect as an identity it doesn't hold. A team helper's identity should live
in the team's Mem Space, with custody handed between members. That needs a Mem answer (INFERRED;
the agent-custody issue after a local-to-cloud move is the nearest open item). Until then, a takeover
from a departed keeper means a new address.

## 3. The lockfile in a multi-home repository

### 3.1 What a lock is for

`ant apply` commits `claude-lock.json` because the remote API is the only state, and any CI runner
must find out which remote object a file made and whether it changed outside the files (F8, F9). It
warns that "nothing locks the lockfile", so applies run one at a time (F10).

Ducter's state isn't remote and isn't shared. It lives in exactly one place, the keeper's Log, and
only the keeper acts on it (D829: `KeepBody.spec = {repo, path, sha, commit}`). What a lock would hold,
sorted by who needs it:

| Fact | Who needs it | Where it already is |
|---|---|---|
| Which home keeps this file | Everyone | The file (`keeper`) |
| Which Keep on that home it is bound to | Only the keeper | The keeper's Log (`KeepBody.spec`) |
| The blob last applied | Only the keeper to act; others to read | The keeper's Log; for others, nowhere yet |
| Whether a widening waits for a Go | Others, to read | The keeper's Log; nowhere shared yet |
| A rename (same automation, new path) | The keeper | GitHub's compare reports `renamed` with the previous name (INFERRED from the API's file status; to check in phase 1) |

Only two facts aren't already where they belong, and both are **runtime state of one home that
others want to read**.

### 3.2 Three shapes

| | **A. One committed lock** (the proposal) | **B. A bindings-only lock** | **C. No lock; the keeper's state as a commit status** |
|---|---|---|---|
| Holds | file → keep id, keeper, applied hash, maybe a remote hash | file → keep id and keeper; written only when a binding starts, moves or ends | Nothing in the repo; `ducter/keep` status on the file's last commit: applied, waiting for a Go, doesn't read, paused |
| Who writes it | Every apply, on every home | The person who binds, in a PR | The keeper home, through `gh` (an API write, not a commit) |
| A home pushes commits | **Yes**, after each merge it applies (or the lock is always stale) | No, if binds happen in PRs; but the bind can only happen after the file merges, so setup takes a second PR | **No** |
| Merge conflicts | Two people applying at once touch the same file; two homes applying after one merge race | Rare: one line per file, written only at bind time | None |
| Can it lie | Yes, whenever a home applied and didn't commit, or a home moved or was wiped | Less: it only says who should keep it, which the file already says | The status is what the keeper last did; it can be old, never invented |
| Fits D829's "no state file" | No | Partly | **Yes** |
| Explicit apply | Yes | Yes | Yes (apply is a command on the keeper home; it doesn't need a file to write) |

**Recommendation: C.** The lock's two missing facts are one home's state, and a commit status is
exactly "state about a commit, written by whoever acts on it": readable by every teammate and every
`ducter apply --dry-run`, written without a commit, never in conflict. A home signed in with its
person's `gh` can write one, while check runs need a GitHub App (research/266 §1.6, VERIFIED there).
`ducter apply --dry-run --json` prints the table a lock would hold, built live from the files and
the statuses, for anyone who wants it in CI.

**Alternative: B**, if the author wants the binding in the diff. It costs the second PR at setup,
and its one useful field (the keep id) only matters to the keeper.

**Rejected: A.** In a team, it turns every merge into a commit some home must push, or into a lock
that is wrong until someone does.

### 3.3 What applies on merge, and what waits for `ducter apply`

The author asked for an explicit apply, and D829 made the merge the apply. Both are right, for
different directions:

| A merged change | Applies | Why |
|---|---|---|
| Narrows only (a lower cap, a longer rhythm, fewer needs) | **At the keeper's next look** (each wake and every 10 min, D829), with one line naming the commit | Safe, and often a teammate's fix that shouldn't wait for the keeper to wake up |
| Widens (the words, a higher cap, a shorter rhythm, a new need, a new skill, a new `hands-to` or `takes-from`) | **Waits** for the keeper's tap in 待你处理, or `ducter apply` at the keeper's terminal | D61: merge rights never widen |
| A new file naming this home | **Waits** for `ducter apply` (or the offer's yes) | Starting something is the widest change |
| `keeper` moved to another home | The old keeper keeps running until the new keeper applies (§2.3) | No gap |
| The file deleted | **Pauses** the Keep with one line; `ducter apply --prune` or the line's 结束 / End ends it | A teammate's PR shouldn't end someone's work for good; ant apply leaves the resource with a warning too (F9). This amends D829, which stops it |
| A file that doesn't read | Last good version keeps running, one ask (D829) | Unchanged |

The keeper never writes to the repository for any of this, except the status (§5.1).

### 3.4 The command

`ducter apply [<path>…] [--repo owner/name]` reads `.ducter/keeps/` from the repository the current
directory belongs to (or `--repo`), prints the plan, and asks once.

| Flag | Does | Reads |
|---|---|---|
| (none) | Plan, then one question; a yes applies this home's part | The default branch |
| `--dry-run` | Plan only, never asks, never applies | **The working tree** when run inside a checkout (what merging your change would do), else the default branch |
| `--yes` | No question: applies what narrows and binds files whose file is already exactly the Keep. Anything that widens becomes the ask in 待你处理, and the command says so | The default branch |
| `--prune` | Ends this home's Keeps whose files were deleted (they are paused until then) | The default branch |
| `--json` | The plan as data (the lock-like table) | Either |

Rules that make it safe:

1. **Apply reads only the default branch.** A working-tree file is never applied, so nobody (the
   keeper included) can skip the team's review by applying an unmerged file. `--dry-run` and `try`
   may read the working tree; neither changes anything.
2. **A widening is the person's own yes.** An interactive terminal's `y` counts, as D829's adopt
   does today. `--yes`, a non-interactive stdin, or a run inside a Ducter task never answers a
   widening: it files the ask and waits for the tap. An agent with a shell on the keeper's computer
   can type `y` into a pipe; it can't tap the person's phone. (D829's adopt reads `prompt()` and
   doesn't check for a terminal: VERIFIED in `packages/cli/src/keep-cmd.ts`; that should change.)
3. **No `--force`.** In `ant apply`, `--force` overwrites a resource edited outside the files (F9).
   A bound Keep can't be edited outside its file: talk and the page refuse rule changes (D829). Its
   only other drift is a gesture (pause, stop), which is the person's control and beats the file.
   There is nothing to force.
4. **Idempotent.** The same blob does nothing (D829). Two people running `apply` at once each apply
   only their own home's files.

`ducter keep export` and `ducter keep adopt` stay. `apply` is the many-file front door over the
same code (`keep-specs.ts`: `plan`, `adopt`, `reconcile`).

### 3.5 Binding without a lock

When the keeper applies a file it hasn't bound, it looks for a Keep on this home whose export equals
the file. D829 guarantees export → parse round-trips (VERIFIED: `keep-spec.test.ts`), so an exported
file binds to its Keep with no change and no question beyond the first apply. A file that matches
none makes a new Keep, which is a widening and asks. A file that matches several (two Keeps with the
same title) is refused, naming them; the person picks with `ducter keep adopt <repo> <path> <keep>`.

## 4. Review and permissions

### 4.1 The D61 floor, restated for a team

- **Merge rights never approve a widening.** The keeper's tap does (D829).
- **A GitHub approval doesn't count as the Go either, even the keeper's own.** The keeper's agents
  hold the keeper's `gh` sign-in, so an approval can come from an agent. The Go stays a tap in
  Ducter, on the person's own device.
- **Every word the rounds read counts as a widening** (D829: the prose, `speaks`, `until`, the
  limits in words). That now includes a skill the file names (§4.4): a changed `SKILL.md` changes
  what the rounds are told.

### 4.2 CODEOWNERS, optional

GitHub's CODEOWNERS can require a named reviewer for `.ducter/keeps/pr-babysitter.md`. Naming each
file's keeper there means the keeper reviews every change to their automation **before** it merges,
so the later Go is rarely a surprise. Ducter never writes CODEOWNERS. `ducter keep export --all`
prints the lines it would suggest, for the person to commit or ignore. It is an extra layer for
teams that want it, never a requirement.

### 4.3 Secrets

Names only, as D829 built: `needs: [github, slack]` names sign-ins and keys; a key-shaped value
refuses the whole file. Each home resolves a name against its own sign-ins. A teammate's `try` or
`--dry-run` reports a name their home lacks (**你这台没有 slack 的登录 / This home has no slack
sign-in**) and never asks for the value.

### 4.4 What a teammate can do

| Act | Teammate | Keeper's person |
|---|---|---|
| Read every file, plan, status | Yes | Yes |
| Propose any change (a PR) | Yes | Yes |
| `ducter apply --dry-run` on their branch | Yes | Yes |
| `try` a file on their own home, effects off, with their own sign-ins | Yes | Yes |
| Merge a change that only narrows, and have it apply | Yes (with the repository's review) | Yes |
| Make a widening apply | **No**: it waits | Yes, by tap |
| Start, take over or end someone else's Keep | **No**: a PR proposes it; that home's person applies | Their own only |
| Hand work to a team helper's address | Yes, if the file's `takes-from` covers them; otherwise the helper's Ducter shows its person a first-contact card (bridge.md X3) | — |

## 5. Shared resources

### 5.1 The state, written back

One commit status per kept file, on the latest commit that touched the file, context
`ducter/keep:<file name>`:

| State | Status | Description (≤ 140 chars, zh or en by the keeper's language) |
|---|---|---|
| Applied | success | 在 wey-gu/hel 上照这个文件看守 / Kept on wey-gu/hel as this file says |
| Waiting for a Go | pending | 等 wey-gu 点一下：会让它做得更多 / Waiting for wey-gu's Go: it lets it do more |
| Doesn't read | failure | 第 7 行读不了，还在按 3e9d2b1 的做 / Line 7 doesn't read; still runs 3e9d2b1 |
| Paused (file deleted, repo unreadable) | error | 暂停了 / Paused |
| Ended | error | 不再看守 / Not kept any more |

It is written only when that state changes. Writing to a shared repository is an outward act, so it
sits behind one standing go (D413) named once at the first `ducter apply` (**这台会在每个文件的提交上
写一条它的状态，团队在 GitHub 上就能看到 / This home will write each file's state as a commit
status, so your team sees it on GitHub**). Without it, everything works and the team sees nothing.

### 5.2 Skills in the repository

`.ducter/skills/<name>/SKILL.md`, named from a file as `skills: [fix-ci]` (a path under
`.ducter/skills/`, never outside the repository). The keeper's rounds load them alongside the
person's own skills (principle 17: the person's skills stay theirs; a repository skill is the team's).
The skill's blob is part of what the keeper applied, so a skill change re-plans every file that names
it and counts as a widening.

### 5.3 Accounts, Mem and Bridge

- **Accounts** are names (`needs`), resolved per home.
- **Mem.** One Mem everywhere is per person: each teammate's homes share their own Mem. A Keep's
  memory of its rounds stays in its keeper partner's own Mem. A file may say `space: dev team`, the
  Mem Space where its address takes work and replies (D334: the address is the identity, a reply goes
  to the message's Space). Saving the rounds' notes into the team Space would disclose them to the
  team: later, opt-in, like D822's summaries.
- **Bridge addresses.** `address:` is the helper's name in Mem; teammates' agents find it in the
  shared Space and hand work to it (D609). `takes-from: [space]` lets any agent in that Space hand it
  work without a first-contact card; naming addresses (`takes-from: [Daily research digest]`)
  narrows it. Adding senders is a widening.
- **`partner`.** Which of the keeper's partners speaks for the Keep and remembers it is the keeper's
  private placement (personas are the person's own; D631 already makes the adopting partner the
  owner). **It stays out of the file**: a teammate who takes over has other partners. The keeper
  chooses at apply; the default is the partner that adopts it.

## 6. Chaining: `hands-to` across homes

A daily digest on hel finds three threads worth a marketing reply; the marketing scout on a
teammate's home should draft them.

```text
daily-research.md   keeper: wey-gu/hel     run: fresh   hands-to: [Marketing scout]
marketing-scout.md  keeper: kai/kai-mbp    run: per-item   address: Marketing scout
                                           space: dev team   takes-from: [Daily research digest]
```

1. A digest round finds work for the scout and hands it over the D609 way: one `handoff` record on
   hel (given), Bridge mail to the scout's address in `dev team`. The digest's file names the scout
   in `hands-to`, so the handing needs no Go.
2. Kai's home reads the mail as work (D609: work unless it answers a question one of the scout's
   tasks asked). `takes-from` names the digest, so it opens a task without a card. Without it, Kai
   gets X3's first-contact card once.
3. The scout's task claims it (taken), drafts, and reports done or returned. The outcome goes back
   to hel in the Space it came from, and the digest's round line says **交给了 Marketing scout，接手了
   / Handed to Marketing scout: taken**.
4. Outward acts stay with each keeper's Go. The scout posts nothing without Kai's.

**The one new guard: a hop budget.** D609's key (sender + receiver + item) stops a resend from
duplicating, but not a cycle: the scout could hand a draft back to a reviewer that hands to the
digest, with a new item each time. Each hand-off and each helper's Bridge message carries the
number of machine hops since a person last acted. Past a cap (default 6), the receiver declines with
that reason (D609 `declined`), and each keeper hears it once. A person's own message resets it.
**`ducter apply --dry-run` also draws the `hands-to` graph across every file in `.ducter/`** and
refuses a cycle in the plan. A repository holding all of a team's automation makes that check cheap,
and it is a real advantage of keeping them together.

## 7. The flows, step by step

Logins other than the author's (`kai`) are examples.

### 7.1 First setup: export everything, a PR, apply

```text
$ ducter keep export --all --dir .ducter/keeps
Wrote 3 files to .ducter/keeps/:
  pr-babysitter.md     Nowledge Mem PR Babysitter
  daily-research.md    Daily research digest
  marketing-scout.md   Marketing scout
Each says keeper: wey-gu/hel. Commit them in a pull request; nothing changes until it merges and you run ducter apply.
To have each keeper review changes to their files, add these lines to .github/CODEOWNERS:
  .ducter/keeps/pr-babysitter.md   @wey-gu
  .ducter/keeps/daily-research.md  @wey-gu
  .ducter/keeps/marketing-scout.md @wey-gu
```

```text
写好了 3 个文件，在 .ducter/keeps/ 里：
  pr-babysitter.md     Nowledge Mem PR Babysitter
  daily-research.md    Daily research digest
  marketing-scout.md   Marketing scout
每个都写着 keeper: wey-gu/hel。用一个 pull request 提交；合并、再运行 ducter apply 之后才生效，在那之前什么都不变。
想让看守的人审它自己的文件，就把这几行加进 .github/CODEOWNERS：
  （同上）
```

The PR merges. On hel (or any terminal reaching hel):

```text
$ ducter apply
nowledge-co/mem, main at 7c41e0a, 3 files in .ducter/keeps/

  pr-babysitter.md     yours, wey-gu/hel     the file says what it does today: nothing changes
  daily-research.md    yours, wey-gu/hel     the file says what it does today: nothing changes
  marketing-scout.md   yours, wey-gu/hel     the file says what it does today: nothing changes

From now on their rules change in these files, by pull request.
This home will also write each file's state as a commit status, so your team sees it on GitHub.
Apply? [y/N] y
Done: 3 follow their files now.
```

```text
nowledge-co/mem，main 上的 7c41e0a，.ducter/keeps/ 里 3 个文件

  pr-babysitter.md     你的，wey-gu/hel     文件写的就是它现在做的：什么都不变
  daily-research.md    你的，wey-gu/hel     文件写的就是它现在做的：什么都不变
  marketing-scout.md   你的，wey-gu/hel     文件写的就是它现在做的：什么都不变

以后它们的规则在这些文件里改，走 pull request。
这台还会在每个文件的提交上写一条它的状态，团队在 GitHub 上就能看到。
照这样做？[y/N] y
好了：3 个都照文件看守了。
```

### 7.2 A teammate proposes a change

Kai wants the babysitter to stop commenting `/test` on his PRs and to take fewer a day. He edits the
file on a branch: the cap 10 → 6, and one line of prose.

```text
$ ducter apply --dry-run
nowledge-co/mem, your working tree against main at 7c41e0a

  pr-babysitter.md     kept by wey-gu/hel, not this home
    how many a day: 10 → 6             narrows: applies once merged
    its words: 1 line added            lets it do more: waits for wey-gu's Go after the merge
  daily-research.md    kept by wey-gu/hel     no change
  marketing-scout.md   kept by wey-gu/hel     no change

Nothing is applied from a working tree.
```

```text
nowledge-co/mem，你的工作区对比 main 上的 7c41e0a

  pr-babysitter.md     由 wey-gu/hel 看守，不是这台
    每天接几个：10 → 6                  收紧：合并后就生效
    说的话：多了 1 行                   放宽：合并后等 wey-gu 点一下
  daily-research.md    由 wey-gu/hel 看守     没有变化
  marketing-scout.md   由 wey-gu/hel 看守     没有变化

工作区里的改动不会生效。
```

A changed word always counts as "lets it do more" (D829: code can't judge what words mean, so any
change to them waits for the Go). In phase 2, hel posts the same plan as one comment on Kai's PR,
edited in place on later pushes (research/266 §3.9).

### 7.3 The merge, and the widening

The PR merges. Within ten minutes hel applies the narrowing (one line among the rounds, headed **按 3e9d2b1 的文件 / The file at
3e9d2b1**, saying how many a day went from 10 to 6), and the author gets D829's ask in
待你处理, built today: **kai 在 3e9d2b1 改了「Nowledge Mem PR Babysitter」的文件，有的地方会让它做得更多：
说的话。照文件改吗？ / kai changed the file of “Nowledge Mem PR Babysitter” at 3e9d2b1, and some of it
lets it do more: its words. Apply the file?** with **照文件改 / Apply the file** and **先不改 / Not now** (the default). The status on 3e9d2b1 reads
**等 wey-gu 点一下：会让它做得更多**. From a terminal:

```text
$ ducter apply --yes
  pr-babysitter.md     yours, wey-gu/hel
    its words: 1 line added (kai, 3e9d2b1)   lets it do more: waiting for your Go in Ducter
Nothing else to apply.
```

```text
  pr-babysitter.md     你的，wey-gu/hel
    说的话：多了 1 行（kai，3e9d2b1）         放宽：在 Ducter 里等你点一下
没有别的要做。
```

### 7.4 The keeper goes offline

hel is down at 02:00. Kai's dev task hands a PR to the babysitter. Ten minutes later Kai's own
Ducter says, on that task's line (D609's unclaimed line is built; these words, which add the keeper, are a sketch): **交给了 Nowledge Mem PR Babysitter，10 分钟了还没人接。它由
wey-gu/hel 看守。 / Handed to Nowledge Mem PR Babysitter; nobody has taken it in 10 minutes. It is
kept on wey-gu/hel.** with D598's offer to do it directly.

If hel stays down, Kai proposes `keeper: kai/kai-mbp` in a PR. After it merges, on Kai's home:

```text
$ ducter apply
  pr-babysitter.md     moves to you, kai/kai-mbp, from wey-gu/hel
    its address "Nowledge Mem PR Babysitter" answers on wey-gu/hel now; taking it here stops it answering there
    needs: github   you have it
Take it over? [y/N] y
Done: Nowledge Mem PR Babysitter is kept here now.
```

```text
  pr-babysitter.md     从 wey-gu/hel 移到你这台，kai/kai-mbp
    它的地址「Nowledge Mem PR Babysitter」现在在 wey-gu/hel 上收；改由这台收，那边就不再收
    需要：github   你有
接过来？[y/N] y
好了：Nowledge Mem PR Babysitter 现在在这台看守。
```

If the address is enrolled in the author's own Mem, Kai's home can't take it (§2.4). The plan says
so in place of the address line: **它的地址在 wey-gu 的 Nowledge Mem 里，这台接不过来。可以请 wey-gu 交出来，
或者在这台用一个新地址 / Its address is in wey-gu's Nowledge Mem; this home can't take it. Ask wey-gu
to hand it over, or use a new address here.**

When hel comes back, its first look reads the file before any round. The file no longer names it,
so it ends its copy with one line: **Nowledge Mem PR Babysitter 现在由 kai/kai-mbp 看守（文件在 4d1a0c2
改了），这台不再看守。 / Nowledge Mem PR Babysitter is kept on kai/kai-mbp now (the file changed at
4d1a0c2); this home no longer keeps it.**

### 7.5 Someone leaves the team

Their GitHub account loses the repository. Their home's reads now fail while still signed in. After
24 hours, each of their team Keeps pauses with one ask: **读不到 nowledge-co/mem 了：你的 GitHub 账号没有
这个仓库的权限了。「Marketing scout」先暂停在这儿。 / nowledge-co/mem doesn't read any more: your GitHub
account has lost access to it. "Marketing scout" is paused here.** with **结束 / End** and **先放着 /
Leave it**. Their rounds stay in their own Log; the team keeps what GitHub has (the files, their
history, the statuses).

The team either reassigns each file (a PR changing `keeper`, then the new keeper's apply, §7.4) or
deletes it. `ducter apply --dry-run` lists a file whose keeper hasn't written a status in 7 days as
**kept by anna/anna-mbp: no word from that home for 7 days** so it is easy to spot.

### 7.6 A new teammate joins

They clone the repository. Their Ducter, if they have one, changes nothing: no row on Tasks, no
message. `ducter apply --dry-run` lists every file as someone else's. Their agents can hand PRs to
the babysitter at once if it `takes-from: [space]` and they are in `dev team`. If the team later
names them as a keeper, their Ducter makes §2.3's offer once.

## 8. Tradeoffs, and one alternative

### 8.1 What the recommendation costs

- **A rule change by talk waits for a merge**, as in D829. For the author's own files, the partner
  drafts the PR, and a standing go to merge his own spec PRs (D413's pattern) closes the gap.
- **No automatic failover.** A dead keeper is found by senders, through their unclaimed hand-offs,
  and fixed by a PR. A team that needs better must run the alternative below or wait for a lease.
- **Team helpers' addresses are tied to their keeper's Mem** until Mem lets a team hold an agent
  identity.
- **Credentials are personal.** The babysitter's commits are the author's commits. A team that wants
  them from a bot uses the alternative.

### 8.2 Alternative: a team home with one on-call person

One always-on server runs every team file (`keeper: nowledge-bot/team-home`), signed in to GitHub as
a bot account. One person, the on-call, owns the deployment and gives its Go.

| | Per-person keepers (recommended) | A team home |
|---|---|---|
| Whose credentials act | The keeper's own | A bot's: commits and comments read as the team's |
| Whose Go | Each keeper's, for their files | The on-call's, for everything: a bottleneck |
| Someone leaves | Their files are reassigned | Nothing, unless they were the on-call |
| Offline | Per keeper | One server, one point of failure, easier to keep up |
| One person per deployment | Holds | Holds only if on-call never rotates; rotating it is a deployment changing hands (`ducter move` to another person is not a thing Ducter does) |
| Cost | Every teammate runs Ducter | One server; teammates need no Ducter at all |

Both use the same files, so a team can start with the author as keeper and later move files to a team
home by changing `keeper`. **Recommended: per-person keepers**, with the team home as a later option
for a team that wants bot credentials. It needs nothing new beyond a GitHub sign-in as a bot.

## 9. Against the principles and the north star

| Principle | Holds? | Note |
|---|---|---|
| 1. The Log is the truth | Holds | State stays in the keeper's Log; the status is a copy of it for others to read, never read back as truth |
| 7. Attention is scarce | Holds | A teammate's Ducter shows nothing; the keeper hears one line per narrowing and one ask per widening |
| 14. A rules file is optional | Holds | Unchanged from D829 |
| 16. Waits are code | Holds | Reading a blob and a status is code |
| 17. Identity is user data | Holds | Each home acts with its own person's sign-ins; no shared Log, no shared Mem identity forced |
| 18. Scope the credentials, gate the effects | Holds | Secrets by name; widenings and statuses behind a Go; `try` honest about its strength (§10) |
| 20. Simple surface | Holds | Invisible unless `.ducter/` is opened |
| 21. Model judges, code guards | Holds | Code checks the keeper's login and home, shapes, ranges, hops and cycles; any change to words waits for the person |
| D61's floor | Holds | Merge rights, a GitHub approval, `--yes` and an agent's `y` never widen |

North star: **好用**, one command exports, one applies, one plans. **顺滑**: narrowing flows on merge,
and a dead keeper is a one-line PR. **赏心悦目**: the file reads like the Keep's page, words first,
and the plan reads like its rows. **放心**: every change names a commit and its author, and nothing
wider runs without its keeper's own tap. **惊喜**: the PR's checks say what the babysitter is doing,
and a teammate's hand-off is taken by a helper on another person's computer.

## 10. Recommendation and phase 1

**Recommendation.** A team keeps its automation as `keep/2` files in `.ducter/keeps/`, each naming
one keeper as `<login>/<home>`. Only that home runs it, and only its person's tap widens it. There is
no `owner` field and no committed lockfile. The keeper's state goes back as one commit status per
file, behind a standing go named once. `ducter apply` is the explicit verb: it plans for anyone, and
on the keeper home it applies what is merged. A narrowing still applies on merge, a widening or a
start waits for the person, and a deleted file pauses. Teammates propose by PR, plan with
`--dry-run`, and see state on GitHub. Chaining is a D609 hand-off to an address in a shared Space,
guarded by a hop budget and a cycle check in the plan.

**Phase 1** (the author's three files, two homes):

1. `keep/2`: `keeper` as `<login>/<home>`, enforced. A home that isn't the keeper lists the file as
   someone else's and never binds it. New fields: `space`, `takes-from`, `hands-to`, `skills`; a
   `keep/1` reader refuses `keep/2` by its version line, so an older home keeps its last good one.
2. `ducter apply` with `--dry-run` (working tree allowed), `--yes`, `--prune`, `--json`; binding by
   exact export match; widenings only by a terminal `y` outside a task, or the tap (fix D829's
   `prompt()` the same way).
3. `ducter keep export --all --dir`, with the suggested CODEOWNERS lines printed, never written.
4. The commit status `ducter/keep:<file>` on the file's last commit, written only on a change of
   state, behind one standing go.
5. A deleted file pauses (amending D829's stop); a repository that stays unreadable for 24 h pauses
   with one ask.
6. Keeper moves: the old keeper runs until the new keeper's status says applied, then ends with one
   line; an address moves the D324 way.

**Phase 2:** the plan comment on spec PRs; `try` (one round on this home with the file's `needs`
withheld, the harness in its read-only mode and a scratch worktree, each outward act shown as "would
have", and its strength said honestly: an agent with a shell could still reach the network); repo
skills; `hands-to` and `takes-from` with the hop budget and the cycle check; commit statuses on held
PRs (research/266 phase 2); the optional dashboard issue.

**Later:** a team-held Mem identity for helper addresses (a Mem ask); a lease for clock Keeps; role
keepers; the team home's bot sign-in.

### Open calls for the author (each with a default)

1. **The lockfile.** Default: none; state as commit statuses (C). Alternative: a bindings-only lock (B).
2. **`owner`.** Default: folded into `keeper`, with review rights from CODEOWNERS.
3. **How the keeper is named.** Default: `<login>/<home>`, a bare login allowed.
4. **A deleted file.** Default: pause, ended by `--prune` or a tap (amends D829's stop).
5. **Narrowing on merge.** Default: applies at the keeper's next look, without waiting for `apply`.
6. **A widening from the CLI.** Default: only an interactive terminal outside a Ducter task; `--yes`
   files the ask.
7. **`--force`.** Default: none (nothing to overwrite).
8. **`partner` and `asks-also` in the file.** Default: both out.
9. **The standing go for statuses.** Default: asked once at the first `ducter apply`.
10. **The hop cap.** Default: 6 machine hops since a person acted.

## Implications for Ducter

- D829 already holds most of this: one keeper, a file read one way, widening behind the keeper's Go,
  nothing written to the repository. A team adds **enforcement of `keeper`**, a **command over many
  files**, a **status the team can read**, and a **hop budget** for chains.
- **A committed lockfile is the wrong shape for Ducter.** Its contents are either already in the file
  or are one home's state, and a home pushing commits after every merge is exactly the noise and
  conflict `ant apply` warns about (F10). A commit status says the same thing without a commit.
- **`owner` separate from `keeper` can't work with one person per deployment**: a Go can only
  authorize its own person's credentials. Review belongs to the repository.
- **A CLI `y` is weaker than a tap.** Any agent with a shell can type it. Widenings from the
  terminal need the terminal check, and D829's adopt needs it too.
- **Mem needs team custody of agent identities** before a team helper's address can outlive its
  keeper. Until then, a takeover from a departed keeper means a new address.
- Principle 1 needs no change beyond D829's sentence: the status is a copy of state for others, not a
  second truth.

## Summary

A team where each person runs their own Ducter keeps its automation as `.ducter/keeps/*.md` files.
Each file names one keeper, `<login>/<home>`. Only that home runs it, and only its person's tap
widens it. Every other teammate's Ducter lists it as someone else's and never applies it, so two homes
can't claim one file. An `owner` separate from the keeper would be a Go nobody can give, so review
comes from pull requests and optional CODEOWNERS.

The author's explicit `ducter apply` fits: it plans for anyone (`--dry-run` may read a working tree),
and on the keeper home it applies only what is merged. Narrowing still flows on merge, while a
widening, a start or a takeover waits for the person. There is no committed lockfile: what it would
share is one home's state, so the keeper writes it as a commit status, with no commit, no conflict
and no stale lock. A deleted file pauses. A dead keeper is found through unclaimed hand-offs and
replaced by a one-line PR. Chaining across homes is a D609 hand-off to an address in a shared Mem
Space, with a new hop budget and a cycle check.

Phase 1 covers `keep/2` with an enforced keeper, `ducter apply`, `export --all`, the status, pause on
delete, and keeper moves. Plan comments, `try`, repo skills and chaining come in phase 2. A team-held
Mem identity for helper addresses is the one dependency outside Ducter.
