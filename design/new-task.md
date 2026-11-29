# New task: opening a task yourself (D128, D185, D186, D197, D202, D203, D204)

The power path: the user opens a task with their own words, picks where and (optionally) who,
and the task starts at once. Never required: saying it to the partner still works and stays
the default. Decisions: D128, D185 (the card redone; starting later, on a schedule, on an event,
or until), D186 (projects by hand), D197 (a folder on your Mac for a home on a server) in
`decisions.md`. Glossary rows: `product-model.md` §1 ("a
task the user opens themselves").

**Status.** Built end to end. Core, protocol, runner, the Go protocol mirror and the CLI are
tested (`packages/core/test/new-task.test.ts`, `packages/cli/test/talk.test.ts`) and checked
live on a scratch Ducter. The desktop card, ⌘N, By project, the Changes header and `open_task`
are in `apps/desktop/internal/views/{newtask,byproject}.go` (`newtask_test.go`, screenshots
in `.shots/newtask-ui/`); the phone's sheet and `open_task` in `apps/web/src` (`web.test.ts`,
shot against `apps/web/demo-newtask.ts`). D185/D186 built 2026-11-11: core
(`packages/core/test/{new-task,work-over-time}.test.ts`), desktop (`newtask_test.go`, shots in
`.shots/newtask/` before/after, zh/en), web (`apps/web/test/newtask.test.ts`, shots in
`.shots/newtask/web/`, phone and wide, light and dark, zh/en). D197 built 2026-11-11: core
(`new-task.test.ts`, a fake worker), runner (`worker.test.ts`, `folderInfo`), desktop
(`newtask_test.go`, a home elsewhere with and without this Mac's worker), web (`newtask.test.ts`).
D202 built 2026-11-11: core (`packages/core/test/tune.test.ts`), runner (`runner.test.ts`,
`harnesses.test.ts`, `worker.test.ts`), CLI (`talk.test.ts`), desktop (`newtasktune_test.go`, shots
in `.shots/d202/mac/`), web (`apps/web/test/tune.test.ts`, shots in `.shots/d202/web/`, phone, light
and dark). D698 (#289) built 2026-11-29: the model step under Who ("The model step" below),
the can't-read line, 你选的 / Remembered tags, and the one clear line when a model is refused or
replaced (`note.model_refused`); shots in `.shots/modelpick/`. D203 built 2026-11-11: protocol (`repos.ts`), runner (`worker-repos.test.ts`, the `repos`
and `browse` ops on a real scratch disk with links), core (`found-repos.test.ts`, a fake worker),
desktop (`newtaskfind_test.go`, shots in `.shots/d203/mac/`), web (`apps/web/test/find-folder.test.ts`,
shots in `.shots/d203/web/` against `apps/web/demo-find.ts`, phone, zh/en, light and dark). D204
built 2026-11-11: protocol (`ducter-folder.test.ts`: the folder rule and the address checks), runner
(`worker-repos.test.ts`: the `repos` and `clone` ops with git faked; `integrate.test.ts`: both
worktree places archive), core (`found-repos.test.ts`), CLI (`uninstall.test.ts`), desktop
(`newtaskclone_test.go`, shots in `.shots/d204/mac/`), web (`apps/web/test/clone-folder.test.ts`,
shots in `.shots/d204/web/` against `apps/web/demo-clone.ts`, phone, zh/en). Not yet reviewed by the
user; no live clone has been run (tests fake git).

## Who and how it starts

- **Who:** mostly the heavy multi-agent developer, who knows exactly what to hand off and to
  whom and wants no middleman rewriting it; also anyone who already knows the words.
- **Before:** "I know what I want; let me just start it." **After:** it is running, in the
  place they picked, with their own words, and the partner will tell them when it's done.
- **First time:** they see 新建 / New task on On hand (the bar's clay button with its ＋, D262; never a FAB),
  or press ⌘N. The card's defaults are already right (last repo, its default branch, the best
  fit); typing and pressing Start is all it takes. D679 (D677): a project row's **＋** in Tasks
  opens the same card with that project, its default branch and the agent used there last already
  set.

## The card (D185)

On the Mac it is a card over the page (a soft scrim, Esc or a click outside closes it and keeps
the words); on the phone, a bottom sheet opened by a **＋** at the top right of On hand, in the
system's light or dark, over a page that only dims slightly (the `--scrim` token, D144). Top to
bottom:

1. **做什么 / What**, focused, then quiet: 你写的话会原样交给它 / It gets your words as you wrote them.
2. **One row of pills**, all one height (the shared `pill` / `Pill`), each opening a short list
   in place (`menuRow` / `MenuRow`; one list open at a time; Esc closes the list first):

| Pill | Default | Its list |
|---|---|---|
| folder (在哪儿做 / Where) | the most recently used | the folders tasks used and the projects added (D186), most recent first, each with its path as ~/… (and **· {computer}** when the places span two computers, D197); then the projects in each computer's Ducter folder (D204), most recently touched first, up to 12 rows in all; with none, **还没有文件夹。/ No folders yet.**; then the ways to get one: on the Mac, 添加文件夹… / Add a folder… for this Mac; **选择文件夹… / Find a folder…** and **从 Git 地址添加… / Add from a Git address…** for each computer that can (see below); a computer too old for them says so; 不用文件夹 / No folder last |
| branch (repos only; a worker's repo too, D197) | the repo's default branch | 从哪个分支开始 / Start from which branch: its 30 most recently committed, the default marked 默认 / default |
| computer (only when real, D157) | the suggested one | 在哪台电脑上做 / On which computer |
| 谁来做 / Who does it | the top candidate at the place's computer, tagged 推荐 / Suggested (why on hover); else the one the user last picked on this client; the pill reads **{agent} · {model} · {effort}** (D202) — with the model step shown, **{agent}** only (the model and effort live on the step) | every agent on every computer, one row each (D202): those that can here, best first, its one reason under it; then each that can only on another computer, **在 {computer} 上** (see below); a blocked one greyed with why. Once one is chosen and the list closes, the model step stands under the pills: **模型 / Model** and **思考深度 / Effort**, each opening its list in place (D698 #289; see below) |
| 什么时候开始 / When it starts | 现在 / Now | 现在 · 定时 · 定期 · 等条件满足 · 一直做到…, each with one line of what it means |

3. **When it doesn't start now**, one line under the pills: At a time: 今天 / 明天 / 后天 and a
   typed time (9, 9:00, 21:30, 9.30); On a schedule: 每天 / 工作日 / 每周 (and a day) / 每隔几小时
   (1, 2, 4 or 8, round the clock) and the time; When something happens: **等到** and what it
   waits for; Keep going until: **做到** and what must hold (Return starts).
4. **The foot:** one line on the left (what didn't work, in the failed ink; or **开始了：「X」** with
   **打开 / Open** after ⇧⌘⏎; or the keys **⌘⏎ 开始 · ⇧⌘⏎ 开始并新建下一个**), then **取消 /
   Cancel** and **开始 / Start** (**安排 / Schedule** for a time or a schedule) at one height.

**⌘⏎** (anywhere in the card) starts: `task_new`, then on `task_new_result` ok it opens that task
(Esc returns to where the user was); a time or a schedule instead closes the card on On hand.
**⇧⌘⏎** starts and keeps the card, empty, with the same folder, branch, agent and when. A failed
open keeps the card and its words, with the reason in the foot (offline, not a repo, no agent, a
time already past, nothing to wait for, else `message`).

What each when does underneath (no new scheduler):

| When | Underneath |
|---|---|
| Now | the task opens (D128) |
| At a time | a routine of the user's own with one firing (`every: "once"`, `date`, `time`, in the client's zone); it opens the task with the words verbatim at that time, then ends. On hand: its calendar with the date, **到时候开始 / Starts then**, **取消 / Don't do it** |
| On a schedule | a routine of the user's own (`by: "you"`), active at once, no proposal card; each run gets the words and one line on which run it is, the agent picked, effect `local_writes`, reports every run; D114's pauses and review hold |
| When something happens | the task opens now with **先等到：{X}\n然后：{words}** and a line asking it to wait with `wait_for` and a check; it rests on Waiting (D112 (4)) |
| Keep going until | the task opens with the words verbatim, then `until` with the condition (D113) |

**An agent on another computer (D202).** For a folder on hel, Claude Code on the Mac is still a
row: **Claude Code 在 Macbook Pro M3 上**. Its second line says what picking it does: **会换到
Macbook Pro M3 上的 ducter / Switches to ducter on Macbook Pro M3** when the places list that repo
on the Mac (same origin, `PlaceChoice.remote`; when neither place knows an origin, the exact folder
the Mac, and the card then moves to that copy (the same branch when it has one; for a repo the Mac
reported, once its branches arrive, D203); else **文件夹要在
Macbook Pro M3 上 / The folder must be on Macbook Pro M3**, and picking it opens the folder list on
the Mac's places only: the projects in the Mac's Ducter folder, **添加文件夹…** for the Mac (D272) and
**不用文件夹** there; with none listed it says **还没有 Macbook
Pro M3 上的文件夹。/ No folders on Macbook Pro M3 yet.** first (D203). A folder there (picked,
found or cloned) picks the agent. For No folder it moves the computer, as D157.

**The Ducter folder (D204, D611).** Each computer has one visible folder of Ducter's own:
`~/Ducter` on a Mac (macOS's own convention for a person's folders) and `~/ducter` on Linux and the
rest (like Conductor's `~/conductor`): `projects/<repo>` for the projects Ducter cloned there,
`worktrees/<repo>/<branch slug>` for new tasks' working copies (the slug ASCII, D522; tasks from
before keep theirs in `~/.ducter/worktrees`). Which folder: `$DUCTER_FOLDER` when set; the path the
person chose on that computer (D611, kept in the home's `Settings.folderPaths` and in the computer's
`folder.json`); a Ducter with a data folder of its own keeps it in `<dataDir>/ducter`; else the first
of `~/Ducter`, `~/Ducter-work`, `~/Ducter-work-2` … on a Mac (`~/ducter`, `~/ducter-work`, … elsewhere)
that carries Ducter's marker `.ducter-folder`, or else the first that is missing or holds nothing but
`projects/` and `worktrees/`. A Mac still finds a marked `~/ducter`, so a folder from before D611 keeps
working (APFS is usually case-insensitive: `~/ducter` and `~/Ducter` are then the same folder). A
folder of that name that holds anything else (a clone of the ducter repo) is someone else's and never
touched (`protocol/src/ducter-folder.ts`). Nothing guesses where people keep code: a computer's
projects are the git repos directly in its `projects/` folder, read from their files (origin, default
branch; no git process). A worker answers the home's `repos` op with `{folder, repos, why}`; the home
reads its own. Kept 10 minutes per computer; the card waits at most 3 s (alongside the branches), a
slower answer is there for the next card, and a computer away says none. They are listed after the
folders tasks used and the projects added, as `found`; a found repo's branches are read when it is
picked.

**Where the folder lives (D611).** It is the computer's, so its row stands in Settings › 在哪儿运行 /
Where it runs on that computer (`DeviceView.folder`): the shared rule row (D592's editRow) named
**Ducter 文件夹 / Ducter folder**, its real path in mono, the whole row the button. Open, the sheet
offers **改成 ~/Ducter / Change it to ~/Ducter** first on a Mac whose folder is still the lowercase
`~/ducter` (one tap, a case-only rename done as two renames), **选一个位置… / Choose a location…**
(macOS's own folder picker for this Mac; a path field for another computer), and **在访达中显示 /
Show in Finder** for this Mac. With `DUCTER_FOLDER` set the row says **由 DUCTER_FOLDER 设定 / Set by
DUCTER_FOLDER** and doesn't open. While it moves the row says **在搬… / Moving…**; refused because
tasks are working there, it lists their titles and **等它们做完再搬 / Move it once they're done**;
done, one plain line: **Ducter 文件夹搬到 {path} 了，{n} 个项目和 {m} 个工作副本一起搬过去。 / The
Ducter folder moved to {path}, with {n} projects and {m} working copies.** The move carries
`projects/` and `worktrees/`, runs `git worktree repair <path>` from each main repository and from
each working copy, and records `folder_moved {from, to, device}` on the home, which place lookups
apply as a prefix mapping; a worker does its move through its `moveFolder` op. A move across disks is
refused (**要搬到另一块磁盘，先自己挪过去，再在这里选它**): copying a tree of repositories is never
silent. The clone field's **会放在 {path}** line links to that row.

**Adding a folder anywhere (D272).** A project is any folder on the computer that does the work;
git is optional. After the folders used and added, the list has one **添加文件夹… / Add a folder…**
per computer that can take one (the home, each reachable worker, and on the Mac this Mac when it is
the home or a worker), with **在 {computer} 上 / on {computer}** under it when there are two or more.
It opens, in place of the list, **添加文件夹到 {computer} / Add a folder on {computer}** with three ways,
in this order:

| Way | Second line | What it does |
|---|---|---|
| **在 {computer} 上新建一个文件夹 / New folder on {computer}** | **放在 {path} 里，不用 git / Goes in {path}; no git needed** | a name (**名字，比如：发票、旅行计划**), **会放在 {path}/{name}。**, **新建 / Create**; that computer makes `<Ducter folder>/projects/<name>` and the home adds it as a plain-folder project (`project_new`, worker op `newFolder`; one folder name, never a path) |
| **选 {computer} 上已有的文件夹 / Choose a folder on {computer}** | **从主文件夹（~）一层层找** (this Mac: **用访达选 / Pick it in Finder**) | the folder browser below; macOS's picker only for this Mac itself |
| **从 Git 地址克隆 / Clone from a Git address** | **用 {computer} 自己的 git 登录** | the clone field below |

The clone field asks where that computer stands with GitHub and, for a GitHub address, says who it
is signed in as, or offers **在 {computer} 上登录 GitHub / Sign in to GitHub on {computer}**: GitHub's
one-time code and link shown in the sheet (**在任何设备上打开这个链接** · **输入这串码** with Copy),
**在等你在 GitHub 上确认…**, **改用密钥 / Use a key instead** (a pasted key, masked, sent once to that
computer's gh), **取消**. That computer runs `gh auth login --web` with no terminal, then
`gh auth setup-git`; a clone that failed for access goes again once signed in. No gh there: the
line says what to install, with **再看看 / Check again**. `ducter git login` is the same on the
computer itself (research/87). Every panel's foot keeps room under its raised button (the clipped
克隆 the author found).

**The browser, and On hand's sheet (D455).** Choose a folder looks through that computer's folders
as that computer sees them, through Ducter (the worker's `browse` op, the home's own): a field over
the list, **输入名字筛选，或输入路径 / Type to filter, or type a path** (a name narrows the folder
shown; text starting with / or ~ lists the folder it names, narrowed to what follows; Return with one
folder left goes in); at the start **最近 / Recent**, the folders tasks used and projects added or
found there (up to 5); each repo with its origin (from its .git/config, never a file of the
person's); inside a repo **这在仓库 {name} 里，添加的是整个仓库。** and, in the sheet, **添加 {name} /
Add {name}**. Folders only, links resolved, a link out left out; the home folder unless that
computer sets **DUCTER_FOLDER_ROOTS** (its own environment, `:`-separated), which names the folders
it allows (offered as chips, **可以找的地方 / Where it can look**) and confines adding there too.
On hand's **＋ 添加文件夹** opens the same three ways in a sheet of their own, the computer chosen
first (`on-hand.md`); added, the sheet closes on that project, and the place is the next card's.
A project added on a second computer with the same origin joins the first one's name
(`ProjectView.remote`): one project, two places.

**Cloning from a Git address (D204, D272).** **从 Git 地址克隆 / Clone from a Git address**, in the
add panel, opens a field in
place of the list: **从 Git 地址克隆到 {computer} / Clone from a Git address on {computer}**, the address
(**https://…、git@…:主人/仓库，或 主人/仓库 / https://…, git@…:owner/repo, or owner/repo**), where it
goes and with whose sign-in (**会放在 ~/Ducter/projects，用 {computer} 自己的 git 登录克隆。**, the real
path from that computer; the line links to that computer's folder row, D611), **返回 / Back** and
**克隆 / Clone**. That computer runs `git clone` into its
`projects/` (the same origin already there is simply that project; another repo of that name is
`<repo>-2`), never prompting, at most 10 minutes; meanwhile **在克隆…大的仓库要几分钟。/ Cloning… A
big repository takes a few minutes.** Done, it is added there and is the card's place (picking the
agent that waited). Failures are one line: not a Git address; not found or no access; no access
(sign in to git on that computer; for GitHub, Sign in to GitHub there, D272); can't reach the address; over 10 minutes; that computer away; or
git's own line. The address is checked strictly before git sees it (https, ssh, scp-like with a
user, `host/owner/repo`, GitHub `owner/repo`; never an option, `ext::`, `file://`, a local path or
credentials), passed after `--`, https and ssh only (`clone.ts`).

**Choosing a folder there (D203, D272).** **选 {computer} 上已有的文件夹 / Choose a folder on {computer}** looks through a computer's folders
one level at a time, from its home folder (~): the head **{computer} 上的文件夹 / Folders on
{computer}** and the path, **上一层 / Up one level**, the subfolders with repos first (the branch
glyph) then by name; tap one to go in. **用这个文件夹 / Use this folder** (not at ~ itself) adds it
there as a project, as 添加文件夹 does, so it is listed next time, and makes it the card's place
(picking the agent that waited for a folder there); **返回 / Back** returns to the add panel. The phone and
the browser offer it for the home and each reachable worker; the Mac for every computer but this Mac,
whose row opens macOS's own picker. Listing is confined to that computer's home folder: the path and each
link are resolved first and anything outside is refused or left out; hidden folders are skipped;
file names are never sent; at most 200 folders (**只列出了前 200 个。/ Showing the first 200.**).

**The model step (D202, D698 #289).** Once who is chosen and its list closes, the step
stands right under the pill row — one obvious step beside Who, not buried inside its list:
**模型 / Model**, the agent's own models on that computer (read from the agent itself, token-free:
OAR `listModels`; Claude Code's named models, not its pinned versions), Ducter's suggestion tagged
**推荐**; and **思考深度 / Effort**, that model's own levels (**低 · 中 · 高 · 很高 · 最高**, Codex's
also **极限**), its own default tagged **默认 / Default** (a model that names none starts the list
with **默认**, which sends nothing); no effort row when the model takes none. Each is a pill
opening its list in place; the step sits in the pills' group (their row gap) and its first pill
starts on the pills' left edge. Once it shows, the Who pill names only the agent (its model and
effort live on the step, and **推荐** appears once, on the model pill); with no step (no agent, or
an agent with no model list) it keeps the summary. A long list scrolls within itself. **Auto vs. an
explicit choice is visible:** with nothing picked the step shows the suggestion (**推荐** stays on
the Who pill while it holds for all of it); the person's own pick is tagged **你选的 / You picked**
— on the step's pill, its list row, and the Who pill's hover — and one quiet line **下次还用它 /
Remembered for next time** appears whenever the current model or effort differs from the defaults:
it is remembered per agent on this client. **Unread in 3 s** (a worker away, an old worker): the
tier table's models, no effort row, and one quiet line **模型列表没读到，先显示 Ducter 知道的。 /
Couldn't read the model list; showing what Ducter knows.** The list is the agent's own, so a
model it added since this Ducter was built is offered (D352); it is read again as soon as the
agent's version changes, else every 10 minutes. With no model picked, a task runs on the agent's
own default (Codex: the person's `model` in `~/.codex/config.toml`, else its catalog's).
**Never a silent substitute:** an explicit model the agent's own live list on the computer the
task goes to doesn't have is refused with one clear line in the card's foot (`{agent} has no
model "X" there. It offers: …`), never started on another model; when the harness itself keeps
another model than the one asked for (Codex's readback, OAR `ModelConfirmationError`), the task
says so in one translated line — **{agent} 没接下你选的 {asked}，用的还是 {reported}。 / {agent}
didn't take {asked}, which you picked; it kept {reported}.** An effort the chosen model on its
computer doesn't offer, or that can't be checked, is dropped with a line in the task
(**这里没有「{effort}」这档思考深度，改用默认的 / Effort {effort} isn't offered here, so it uses
the default**), never sent.

**This Mac's folders (D186, D197, D272).** Choose a folder on this Mac opens macOS's folder picker. Where the window's
Ducter runs on this Mac, the folder is the home's own. Where it runs elsewhere (a server) and this
Mac does tasks for it (Settings › 住在哪儿 › 让这台 Mac 也替 {home} 做事), the folder is this Mac's:
`project_add` carries this Mac's worker id and the home reads the folder through the worker
(`folderInfo`). Where it runs elsewhere and this Mac doesn't, the row is greyed with one line:
**在设置 › 住在哪儿打开「让这台 Mac 也替 {home} 做事」，就能加这台 Mac 上的文件夹。/ To add a folder on
this Mac, turn on "Let this Mac do tasks for {home}" in Settings › Where it lives.** Every other
computer's folders are added through its own 添加文件夹… (D272), never this Mac's picker.

**Which computer (D197).** Only when the listed places span more than one computer does each row's
second line end in **· {computer}**; the list keeps one order, most recent first. **~** is the home
folder of the computer the path is on, read from the path (`/Users/<name>`, `/home/<name>`), never
from this Mac's own home.

Inside an opened task, ⌘N opens the card with that task's place prefilled. On hand's group
header "+" (By project) is 在这儿新建 / New task here, prefilling that place.

`open_task` (`ducter open`): the desktop opens the task as if tapped and brings its window
forward; the phone shows it. Esc (or back) returns to where the user was. Both say
`hello.client` ("desktop", "web").

## On hand by project

A toggle at On hand's head: 按状态 / By state (today's lanes) · 按项目 / By project. Desktop
only; remembered per client (local storage), not a setting. By project:

- Groups by the card's `project` (an added project's name, D186, else a folder's name), else
  the folder's name, else 其他 / Other; then the projects added by hand with nothing yet
  (**还没有事。/ Nothing here yet.**). The header has the group's path as ~/… and "+"
  (在这儿新建 / New task here). At the foot, **＋ 添加文件夹 / Add a folder** (D186): D455's sheet on any computer of the home
  (`on-hand.md`, the project column), never only this Mac's picker.
- A row is `title · kind · branch · +adds −dels · state`: kind is what it waits for (**等 …**) or
  which try of a loop it is (**第 n 次**), else nothing; `place.branch`, `changes.adds` /
  `changes.dels` (absent until counted: show nothing, never 0), the state word.
- What starts later or repeats in that folder (a routine with a place, D185) is a row of its
  group: its calendar page, its name, when in words, and **下次…** (or paused / running). The
  shelf under By project keeps only routines of no folder.

The opened task's Changes header says **改动 · 3 个文件 +42 −7 / Changes · 3 files +42 −7**
from the same `changes`.

## Wire (built)

| Frame | Answer | Notes |
|---|---|---|
| `{t:"task_new_options", place?}` | `{t:"task_new_options", places: PlaceChoice[], candidates: Candidate[], models?: AgentModels[], ducterFolders?: {device, path?, old?}[]}` | Candidates at `place` (default this machine), every agent on every computer (D202). `PlaceChoice` = place (repo, folder or none), name, usedAt, defaultBranch, branches (a worker's repo: asked of it, at most 3 s, D197), added (D186), computer (D197: only when the places span two computers), remote (D202: the origin as host/owner/repo), found (D203, D204: a project in that computer's Ducter folder; its branches only when it is the `place` asked about). `ducterFolders` (D204): each reachable computer's Ducter folder (`device` "local" for the home), or `old` for a worker too old to list, look or clone. `AgentModels` = harness, device (with two computers), from (`live` or `tiers`), models: `ModelChoice` = id, label, suggested, default, efforts, defaultEffort (read alongside, at most 3 s) |
| `{t:"task_new", words, place?, harness?, model?, effort?, clientId?, when?}` | `{t:"task_new_result", ok, clientId, taskId, card}`; for a time or a schedule `{ok, clientId, routineId, routine}`; or `{ok:false, reason, message}` | `reason`: empty, no_agent, not_repo, offline, past, no_condition, failed. `when` (D185): `{kind:"now"}`, `{kind:"at", date, time, tz}`, `{kind:"every", every: day\|weekday\|week\|hours, days?, hours?, time, tz}`, `{kind:"when"\|"until", condition}`. A resend with the same clientId opens nothing twice. Send `harness` only when the user picked someone other than the top candidate; `model` and `effort` (D202) only when they differ from the suggestion and the model's own default, and then `harness` too. An effort the chosen model on its computer doesn't offer, or that can't be checked, is dropped with a line in the task, never sent. An explicit model the agent's own live list there doesn't have is refused by core with one clear line (never a substitute); a harness that keeps another model than asked (OAR's model-confirmation readback) fails the start with `note.model_refused`, one clear translated line on the task |
| `{t:"project_add", path, device?, clientId?}` (D186, D197) | `{t:"project_add_result", ok, clientId, place: PlaceChoice}` or `{ok:false, reason: not_found\|offline\|old\|failed, message}` | A folder on the home's computer, or with `device` on that worker, read there by its `folderInfo` op (`{exists, kind, root, name, defaultBranch?, branches?}`); a folder inside a repo adds the repo. `OnHand.projects` lists the added ones |
| `{t:"folder_browse", device?, path?, clientId?}` (D203) | `{t:"folder_browse_result", ok, clientId, device, path, home, parent?, folders: {name, path, repo?}[], more?}` or `{ok:false, reason: outside\|not_found\|offline\|old\|failed, message}` | A folder's subfolders on the home's computer, or with `device` on that worker (its `browse` op); `path` absent is that computer's home folder. Only under the home folder (D455: or the roots that computer sets, DUCTER_FOLDER_ROOTS; then `roots`), links resolved first, folders only, repos first, at most 200; D455: `folders[].remote` (a repo's origin) and `inRepo {root, name, remote?}`. Using one is `project_add` with the same `device` |
| `{t:"project_clone", address, device?, clientId}` (D204) | `{t:"project_clone_result", ok, clientId, device?, place?: PlaceChoice, existed?}` or `{ok:false, reason: invalid\|not_found\|no_access\|network\|timeout\|offline\|old\|failed, message}` | Clones on the home's computer, or with `device` on that worker (its `clone` op), into that computer's `<Ducter folder>/projects`, then adds it (`project_add`). Up to 10 minutes there (the home waits 11). A resend with the same clientId waits for the same clone |
| `{t:"open_task", taskId}` | the sender: `{t:"open_result", taskId, ok, apps}`; every other live app socket: `{t:"open_task", taskId}` | Apps should say `hello.client` ("desktop", "web"); a `cli` socket is never told. An app that gets `open_task` opens that task as if tapped, and focuses its window |

`TaskCard.openedBy: "you"` marks a task the user opened; `TaskCard.changes` is the cached diff
stat `{files, adds, dels, at}`.

## What happens underneath (built)

- One opening path for the card and `ducter task`: `core/src/newtask.ts` `openYourTask`. The
  title is the first sentence, about 24 Chinese characters or 48 letters, cut with "…". The
  language is the partner's setting, else the words'. The runner logs `task_open` with
  `origin: "you"` and `body_selected` with why `you` for a pick.
- Nothing appears in the conversation at open time. The partner reads a hidden note (a
  user-origin `body_<task>_opened` job_status that clients already hide and that never wakes
  it): 你自己开了「X」/ You opened "X" yourself, the words, and that it may retitle once after
  the first report (task_retitle). Its task list marks the task "the user opened this one
  themselves". The task's report wakes it as usual and it says the result (D124).
- The diff stat: `core/src/changes.ts` asks the runner's `branchChanges` (on a worker too) after
  each turn end, report and state change (debounced 1.5 s), and once for any repo task On hand
  shows uncounted; a report's own count lands at once. On hand never waits for it.

## Not yet

- The computer (D157, `design/where.md` §6.3): a computer part on a Where chip, shown
  only when a repo is on two computers (No folder's is built).
- D202: Claude Code's pinned model versions (claude-opus-4-8, …) in the Model row (todo).
- D698 (#289): a *reported* model per session on the task (what the harness says it runs
  when it matches what was asked) — OAR carries it only to its readback, so the task shows what
  was asked for; the one case where the harness keeps another model is the refusal line above.

- Attachments on the card (todo, trigger: the first brief that needs a screenshot).
- By project on the phone (todo).
- Enforcing "retitle once" in code (today the note asks for it).
- D186's rename and remove of a project (todo; adding a folder on any computer, from any client, is D203 and D204).

## No dead ends: the phone and the Mac card side by side (D204)

Walked 2026-11-11 against the code (both cards; web `apps/web/test/clone-folder.test.ts`,
`find-folder.test.ts`, `tune.test.ts`; Mac `newtaskclone_test.go`, `newtaskfind_test.go`,
`newtasktune_test.go`). "Fixed" is what D204 changed; the rest was already the same.

| Situation | Before D204 | Now, on both cards |
|---|---|---|
| Home = hel (Codex), the Mac its worker (Claude Code); pick Claude Code for a hel repo | Switches to the Mac's copy when the Mac reported one from its guessed folders; else the Mac's list: its found repos, Find a folder…, No folder | Switches to the Mac's copy when the places list one (same origin); else the Mac's list: its Ducter folder's projects, **Find a folder…**, **Add from a Git address…** (fixed: the repo can be cloned onto the Mac from the phone), No folder; cloning or picking one picks Claude Code |
| Home = this Mac alone | Mac: native Add a folder…; web: Find a folder… on the home | Same, plus **Add from a Git address…** on both (fixed); the Mac's own clone row too, since it is git, not a picker |
| A worker away or asleep | Its places stay listed; no Find row for it | Same; no Find or clone rows for it; picking its place says **那台设备现在连不上。** on Start, as before |
| An older worker (no `repos` / `browse` / `clone` ops) | Its list empty with no reason; Find said the server's English sentence | One greyed row **{computer} 上的 Ducter 需要更新 / Ducter on {computer} needs an update** with **到「设备」里更新它…** in place of its Find and clone rows; a failed look or add says **{computer} 上的 Ducter 需要更新，才能这样做。** (fixed, both languages) |
| First run, no folders anywhere | Web: No folder first, then Find a folder…; Mac: No folder alone plus Add a folder… at the foot | **还没有文件夹。/ No folders yet.** first, then the ways to get one (the Mac's Add a folder…, Find a folder…, Add from a Git address…), **No folder** last (fixed: the same order on both, never No folder alone) |
| A clone in flight when the socket drops | (no clone) | The client asks again with the same clientId; the home answers the same clone |
- Recurring on a condition ("every time X happens") from the card: still said to the partner
  (a condition routine needs its check compiled by a model); the card's 等条件满足 is one-shot.
