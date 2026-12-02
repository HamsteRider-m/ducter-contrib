# @ and / in the composers (D534)

The author: 「我们 main ai 和 task 的聊天界面应该能允许 @ 提及其他 task，/ 调出来各种 skill 吧？在 task
里应该还支持 harness 原生的 command 才对？」 This note says what @ and / do in the one composer (D519),
in the partner's conversation and in an opened task, what rides with the words, and which of an
agent's own commands reach it. Evidence per agent is in `research/224-native-commands-through-oar.md`.
Words are the glossary's (`product-model.md`).

## Who, what they feel, how it starts

- **The heavy developer** has six tasks on hand and twenty finished this week. Before: to point the
  partner at one task he retyped its title and hoped the partner picked the right one ("the login
  one" landed on the bench task the conversation was just on); in a task he could type `/compact`
  only if he remembered which agent took it; his own skills were invisible. After: `@lo`, Enter,
  and the words say *that* task; the partner carries it on. `/` in a task lists exactly what its
  agent runs, with its own descriptions, and nothing that would silently do nothing. Feel: 顺滑
  (one key), 放心 (the chip names the real thing; nothing fake is offered).
- **The consumer** types `@` because every messaging app taught them to: the tasks on hand come up,
  pick one, ask about it. `/` shows Ducter's own verbs in plain words (新任务, 照看, 提醒我).
- **The fresh user** meets none of it until they type @ or /. The list says what it finds while it
  waits ("打几个字，找任务、文件、伙伴或 PR") and closes with Esc. No setup, no concept.

## @: refer to something

Typing `@` (at the start, after a space, or straight after CJK text; never inside an address)
opens the list above the caret. Sections, each with its drawn glyph (one ink for all):

| Section | What | Where from |
|---|---|---|
| 任务 / Tasks | on hand first (newest first), then earlier ones once words are typed | the cards; the Past index (⌘K's) |
| 文件 / Files | files in the task's place, by name then path (inside a task only) | the workbench's `find`: `git ls-files` (tracked and untracked, never ignored), else a bounded walk |
| 看守中 / Looking after | Keeps on or paused | the Keeps |
| 伙伴 / Partners | the person's other partners | partners |
| PR 和 issue / PRs and issues | PRs the tasks own, issues they were started from | the cards' `prs` and `source` |

Picking writes `@name ` into the words (the name one line, at most 36 characters, cut at a word
end) and keeps the object beside them. The name is marked in the words on the chip's tint (web: a
backdrop behind the textarea; Mac: the text's own ranges), so the textarea keeps its caret, IME
and undo. Deleting the name drops the reference: only references whose `@name` is still in the
words go (`liveRefs`).

**On send** the words go as typed with `refs: [{kind, id, label}]`. The home resolves each id
(`core/src/mentions.ts`): a task's title, state, latest report, branch and PR; a Keep's line; a
PR's state and the task on it; a gone one is said gone. Code only resolves; the model judges.

- **In the partner's conversation** the message's `refs` are rendered into the partner's turn
  with what each is. A task they @ is what the words are about: carry it on, ask about it,
  compare it, start from it, never a new task for the same work.
- **In a task** the task reads its references after the person's words, fenced as data
  (`<ducter-refs>`), with an @'d task's report, its branch and working copy, and the files it
  changed, so it can read the full diff itself. The opened task shows only the words and chips.

A sent message draws each reference as the chip: its glyph and name inline in the bubble, in the
bubble's own ink on a 13% tint; a task opens, a PR or issue opens its page.

## /: do something

`/` opens the other list. In the partner's composer it may follow a space; in a task only at the
very start of the words (an agent reads a command there).

**The partner's composer**

| Section | Entries | Picking |
|---|---|---|
| Ducter 能做的 / Ducter can | 新任务 / New task, 照看 / Look after, 提醒我 / Remind me, 交给 Ducter / Hand over, 找 / Find | New task, Hand over and Find open their sheets at once; Look after and Remind me become a chip (`/照看`) the partner reads as the ask |
| 你的技能 / Your skills | the person's skills merged from the harnesses this home really has (their tasks see them: the probe's installed agents, deduped by name with project › user › plugin precedence, a symlinked SKILL.md followed), each with its description | a chip (`kill-ai-slop`, the skill's own name, no slash — a skill is not a command); the partner starts a task whose brief uses it by name |

**A task's composer**

| Section | Entries | Picking |
|---|---|---|
| 这个任务 / This task | 暂停 / Pause (while it works), 换谁来做 / Switch who does it, 从这一步开新任务 / New task from this step | runs at once with its sheet |
| {agent} 的命令 / {agent}'s commands | Ducter's `/model` and `/effort` (D282), `/compact` where it reaches the agent, the agent's own catalog read in the task's folder, and its skills where it has a verified native form (Codex `$name`, pi `/skill:name`) | writes that form (`/name `, `$name `, `/skill:name `); sent untouched |
| {agent} 的技能 / {agent}'s skills, as references | an agent with no verified skill form (Antigravity, DeepSeek Harness, Dim when its runtime lists any, Cursor): its skills as labeled references — a skill to read, never a command | a chip; the skill's own name (no slash) is marked in the words, and the task reads its name, description and SKILL.md path on its own computer, fenced in `<ducter-refs>` |

**New task's words** (D703, #295): the same `/` and `@` lists, scoped to the chosen Where (computer and folder) and Who: `/` lists that agent's skills on that computer under **{agent} 的技能 / {agent}'s skills**, as references only — a New task's words become a brief, where no native command could ever run; a picked one writes the skill's own name (no slash) and its ref; `@` lists the home's tasks, Keeps, partners, PRs and issues (no files: there is no task yet). A picked skill rides with the opening (`task_new.refs`) and is resolved into the brief fenced after the words.

**The hand-over's note** (D734, #295 phase 3): **给{name}的话 / A note for {name}** is the same shared composer: `/` lists the skills of the agent Who names on the computer Where names, as references only (no commands: the note becomes briefs), or the home's own skills under **你的技能 / Your skills** while the usual agent is left to pick; `@` lists the home's tasks, Keeps, partners, PRs and issues. On Go the references still in the note ride as `pile_hand.noteRefs`, and every brief the hand-over writes reads them fenced right after the person's note.

**A skill on another computer** (D-PENDING, RFC #386): the computer a task runs on is settled by the
runner's pick, after the words are written, so a skill reference's SKILL.md line is made right
there, in one place for every way words reach a task (a New task, each brief of a hand-over, a note
told to a running lead). When the task's computer lists the skill itself (its own catalog, read by
`/`), the line points at that copy, as before. When the skill was read on the home and the task
runs elsewhere, the line becomes the skill's SKILL.md text, fenced and indented inside the block, at
most 16,000 characters (`SKILL_CARRY_MAX`; a longer one carries its head and says how much came);
if the skill's folder holds scripts, one line says they stay on the home and were not brought.
A skill read on another worker only is said to be there, never given as a path the task can't
read. Nothing is written into that computer's skill folders (D17), and nothing here needs Nowledge
Mem. Routing skills per task, bare workers and script-bearing skills wait in `todo.md`.

Which agent offers what is the registry's `nativeCommands` (harness-facts.ts), read at runtime
through OAR's inventories (a worker's through its own `inventory` op, D703 #295), keyed per task,
agent and computer: a `/switch` to another agent or computer is a new key at once.

**A / never waits on a read (D782).** A cold read is slow: the author's Claude Code with 274
commands took 9 to 20 s alone and over 20 s beside other reads. So the home answers within a short
grace with what it already knows, says `pending` while the read runs, and sends the full answer
once under the same request id. What it knows, best first:

1. this task's last catalog, however old (read again behind it after five minutes), kept across
   restarts (`<data>/catalogs.json`);
2. the last catalog another task of the same agent on the same computer read, without its folder's
   own rows (a project's skill or command);
3. that agent's own group of the person's skills from the home's list, in its form (Claude Code's as
   `/name`);
4. over any of them, the commands the task's live session announced when it started (Claude Code's
   system/init `slash_commands`): every name at once, with the catalog's descriptions.

A read that couldn't happen (a worker away, a place not yet provisioned) is never kept; two / at
once share one read. The partner's / (the home's skills) and New task's and the hand-over note's
/ answer the same way. The selection is a row, not a position, so the list filling in never moves
it; while the read runs one quiet line stands at the foot, **还在读 {agent} 的命令… / Still reading
{agent}'s commands…**.

| Agent | Offered | Not offered, and why |
|---|---|---|
| Claude Code | everything its catalog lists, with descriptions | pickers and screens of its terminal (`/config`, `/color`, `/agents`, `/mcp`…) |
| Codex | `/compact` (OAR's), `/model`, `/effort`, its skills as `$name` | none missing: its TUI's own commands (`/review`, `/diff`, `/status`…) are covered by Ducter's own surfaces (the workbench's changes, the review flow, the task's card) |
| pi | its prompt templates, `/skill:name`, `/compact` | — |
| DeepSeek Harness | `/compact`, `/model`, `/effort`; its skills as references (no verified way to run one by name) | nothing else: its skills are not dressed up as commands |
| Antigravity | `/model`, `/effort`; its skills as references (a sign-in may be needed to list them; no verified way to run one by name) | `/compact`: OAR says it is unverified |
| A person's own ACP agent (a plugin, D763) | exactly the commands it announced in this session (`available_commands_update`, replaced whole on each one), read live from the session and never cached; none before it announces any (D769) | Ducter's `/model`, `/effort`, `/compact` (none reaches it) and skills (no verified form) |

## The popover: one shared control

`MentionPop` (web `composer.tsx`) and `mentionPop` (Mac `mentions.go`), with the reference chip
(`RefChip` / `refChip`), are in the D161 table. Keys: ↑↓ (⌃N ⌃P) walk, Enter or Tab picks, Esc
closes and stays closed until the trigger changes, typing filters; the mouse hovers and clicks
without taking the focus from the words. It stands above the caret on the clay menu's card
(`--floating`, a hairline), at most 340 high and never past the window (it goes below where there
is no room above); its keys' footer always stands inside it while the rows scroll. Every glyph is
in one ink: the list finds things, On hand says how they stand. On a phone or under 560 wide it is a
sheet docked over the composer with only a grabber and 收起 / Close over the first group's name (S4
at most between them; the group names say what it holds), rows 48 tall. While the home answers and nothing is listed yet
it breathes and says so (在找… / 在读 Claude Code 的命令…); a list that stands while the agent's
catalog is still read carries one quiet line at its foot instead (D782); nothing found says
the words typed.

## Quotes are not references (#307)

A quote (引用 / Quote, `remarks.md`) is a place in the conversation: a part of one message with the
person's note, checked against that message as `ReplyRef` describes it. A reference is an object
(a task, a file, a PR, a skill) resolved to what it is now. They share the `<ducter-refs>` fence
and its escaping and nothing else; a quote never becomes a `Ref`.

## What it is not

- Not a rich-text editor: the words stay plain text; the chip is drawn in sent messages only.
- Not a second way to run things: Ducter's actions open the same sheets their buttons open.
- No command is offered that would reach the agent as plain words when the person meant a command.
  A skill on an agent with no verified native form is offered as a **skill reference** — a chip
  carrying the skill's name, description and its SKILL.md path on the computer the task runs on
  (read there and followed, fenced in `<ducter-refs>`; its text instead when that computer can't
  read the path, D-PENDING), labeled a skill, never a command; and in
  New task's words every skill is a reference, because the words become a brief.
- A `/command` the person actually typed stays the message's first word: a note Ducter would
  prepend (what the user changed in the workbench, what waits for the next turn after a
  compaction, a fresh session's seed) goes after it instead (D703, #295).
