# Changelog

## 0.1.171 - 2026-12-04

<!-- whats-new
zh: 把看守绑定到文件时，放宽的改动要你亲手按 Go
en: Tying a Keep to a file: anything that widens it waits for your own Go
-->

**Fixes**
- `ducter keep adopt` now applies only the changes that narrow what a Keep may do. Anything in the file that widens it waits for your Go in Ducter, the same as a merged change does.
- `ducter keep adopt` asks only in your own terminal; run from a script or with no terminal, it changes nothing.

## 0.1.170 - 2026-12-04

<!-- whats-new
zh: 每天挑几处值得你亲自去回的讨论；Hacker News 插件
en: A few places worth your own reply each day; a Hacker News plugin
-->

**Places worth your reply**
- A routine that looks at Hacker News, X and Reddit now brings back at most five picks a day, closest fit first: the question as a link, why it fits, and where, how hot and how old each one is. Picks it already showed you aren't shown again.
- A pick can carry a short draft reply to copy and edit. Ducter never posts it.
- Settings › Plugins has a new Sites group with Hacker News: it reads public Hacker News only, never signs in or posts.
- The X account row is titled X.

**Fixes**
- A routine's finished round no longer shows as failed when its one-line summary couldn't be read; it writes one line, always.
- A routine set to your own time zone no longer runs a second time at the server's clock after a restart.

## 0.1.169 - 2026-12-04

<!-- whats-new
zh: 看守的规则可以写进仓库里的一个文件，团队一起审
en: A Keep's rules can live in a file in your repo, reviewed like code
-->

**Rules in a file your team reviews**
- `ducter keep export <keep>` prints a Keep as a short Markdown file: its rules on top, your own words below. Put it in your repo and merge it.
- `ducter keep adopt <repo> <path>` ties the Keep to that file after one Go. Ducter reads it from the default branch every few minutes; a merge is the change.
- A change that only narrows what it may do applies by itself, with one line naming the commit. One that widens it waits for your Go: merge rights never skip it.
- A file that doesn't read keeps the last good version running and says so once; a deleted file stops the Keep.
- On a Keep tied to a file, "from now on" changes are offered as a drafted PR. Pause, resume, run now and this-round-only stay instant.
- The Keep's page says where its rules live, at which commit.

## 0.1.168 - 2026-12-04

<!-- whats-new
zh: 读 X、Reddit 和 Hacker News，都走正规的路
en: Read X, Reddit and Hacker News the proper ways
-->

**Reading the web**
- X: connect it through OOMOL or your own OpenConnector with read access only. Its card says your own X developer account pays for reads, about $0.005 a post, so set a monthly cap there.
- X's own server at `https://api.x.com/mcp?read_only=true` is accepted too; it says it only reads, so reading doesn't ask you, and anything that changes something still does.
- Two X actions that change things but are labelled as reads upstream now ask you first.
- Routines look at Reddit through web search only and never open reddit.com; when they find nothing they say so once. Hacker News is searched by date across stories and comments.
- Ducter only reads these: you post and reply yourself.

## 0.1.167 - 2026-12-04

<!-- whats-new
zh: 中文换行不再把一个词拆开
en: Chinese lines no longer break inside a word
-->

**Reading**
- Chinese lines now break between words, never inside one: in settings, on your tasks and in the conversation on the web and phone, and in the Mac app's settings and task lists.
- Copying text no longer carries invisible break marks.

## 0.1.166 - 2026-12-04

<!-- whats-new
zh: 第一句问候就用你的语言；设置又顺了一轮
en: The first hello in your language; another settings pass
-->

**Your first hour**
- Your partner's first hello, and its "I can think now", show in your app's language on every device, even if another device opened Ducter first. Switch language and they follow.

**Settings**
- Find a setting now finds Let your other AI tools find what we talk about, with whether it is on.
- Updates list what will update before the Update button.
- Saved sign-ins and cards say what they are for only while the list is empty.
- An install command on a phone breaks only after a slash, and a computer's name stays whole.

## 0.1.165 - 2026-12-04

<!-- whats-new
zh: 装好 AI agent 那一刻，伙伴会告诉你它能想事情了
en: Your partner says so the moment it can think
-->

**Your first hour**
- When your first AI agent is ready, the hello drops its "nothing to think with yet" and your partner says once that it can think now.
- `ducter doctor` says any one agent is enough, Claude Code or Codex on your own plan or an API key; the rest is under `--verbose`.
- Pairing a phone on a new computer says what the phone needs and offers Set it up for me.
- Your devices says when this computer has no AI agent yet, with Add an AI agent.
- The Mac's first run speaks to someone with no AI plan yet.

## 0.1.164 - 2026-12-04

<!-- whats-new
zh: 第一次打开就能开始，聊过的也能让别的 AI 找到
en: A smoother first hour; your other AI tools can find our talks
-->

**Your first hour**
- `ducter up` starts on a new computer with no AI agent yet, and says how to add one in the window.
- The conversation opens on the hello, not below it.
- Under the key card, Add an AI agent installs Claude Code or Codex on your own plan.
- When your first task finishes, the web and phone say what comes back and how it was checked, once.

**Memory**
- New in Settings › Memory, off until you turn it on: Let your other AI tools find what we talk about. Each part of our conversation goes to your Nowledge Mem as a short summary, never the chat itself; a part with someone else's words, or anything like a key, stays here.
- The first time something another AI tool kept comes back, one quiet line offers it. After No thanks it doesn't ask again.

## 0.1.163 - 2026-12-04

<!-- whats-new
zh: 点开 HTML 文件，直接看排好版的页面
en: Open an HTML file to read it as a page
-->

**Files**
- An HTML file sent in a conversation or made by a task now opens as its page, on the Mac, the web, iPhone and Android. Source shows the HTML itself.
- The page runs on its own, away from Ducter: it can't reach your conversations, your sign-ins or your files. A link in it opens in your browser.
- A page that tries to load things from the internet says so under it.

## 0.1.162 - 2026-12-04

<!-- whats-new
zh: 同一台电脑上可以加第二个 Claude Code 或 Codex 账号
en: Add a second Claude Code or Codex account on the same computer
-->

**Your agents**
- Add another Claude Code or Codex account on the same computer from Your partner or Your devices: sign in once, and each account shows as its own row with its own room.
- When one account hits its limit, a task moves to the other account on the same computer and carries on where it was. The task says which account it moved to.

**Talking hands-free**
- On iPhone, a talk you started keeps going when you switch apps, and the Lock Screen shows it with pause and stop. A call, an alarm or unplugged earphones end it, and the conversation says why.

## 0.1.161 - 2026-12-04

<!-- whats-new
zh: 设置里的规则一条一行，展开的行不再重复
en: Task rules one per line, and open rows say things once
-->

**Settings**
- Task rules show one rule per line, two at most, with how many more.
- An opened row no longer repeats its closed line above what it opens.
- When your partner picks the agent for each task, the card shows your partner, not one agent.
- More lists its rows in the same order on the Mac and the web.
- Memory's Details has its arrow, and the Partner page's title has its art like the others.
- On iPhone, a version number like 0.7.34 no longer breaks across lines.
- On a wide window, a long settings page scrolls instead of being cut off.

## 0.1.160 - 2026-12-04

<!-- whats-new
zh: 登录 Nowledge Mem 少一步，设置里各页更清楚
en: Signing in to Nowledge Mem takes one step less, and Settings reads clearer
-->

**Memory**
- Signing in to Nowledge Mem starts with Get a connect link from Nowledge Mem, which opens the right page in Mem.
- On the Mac, copy the link in Mem and come back: Ducter offers Sign in with the link you just copied. One tap signs in; the link is never kept.

**Settings**
- Accounts that read alike now say their app, like Slack and Slack bot.
- Your partner's limits show one agent per line.
- New tasks start, When a limit runs out and On my own, or ask you first say where they stand before you open them.
- On a phone, a choice like Tuwa's daily limit stays inside its card, and View stays beside its words in Memory.
- About on the Mac no longer repeats which Macs need an update.
- Import says when something is not on this computer yet.

## 0.1.159 - 2026-12-04

<!-- whats-new
zh: 想改什么设置，跟伙伴说一声就改好了
en: Tell the partner which setting to change, and it's changed
-->

**Settings**
- Say it in your own words, like "don't ping me between 11pm and 8am" or "stop telling me what you find", and the partner changes the setting. A line under its reply says what changed, with Undo.
- Turning on Agent messaging lets other agents reach the partner, so it comes as a card and waits for your tap.
- Light and dark are each device's own: the line offers to switch the device you're reading on.
- Sign-ins, keys and pairings stay yours: the partner says so and a line opens the right row in Settings.
- On a narrow screen, a quiet line's action stays beside its words. On the Mac, Undo is bold like on the web.

## 0.1.158 - 2026-12-03

<!-- whats-new
zh: 点开子 agent，看它自己的整段对话
en: Open a subagent to read its whole conversation
-->

**Tasks**
- Tap a subagent in a task's background list to read its own conversation: what the task's agent asked it, every step with its result, and what it found. It is read only, updates while it runs, and every back returns to the task.

**Without asking**
- After the first time, a write you let go without asking is no longer said again in a separate line when the partner already answered; it answers from what the service returned, and the write is still in Done for you. Thanks to kikko-me for the fix.

**Settings**
- The looks section has one title on every client: Look.
- On the Mac, arrow keys move between look tiles and Space or Return wears one.
- A task that couldn't move to another computer now says why in your language, and that it stays where it was. A computer's name never breaks across lines.
- Find a setting finds Where files are kept.

## 0.1.157 - 2026-12-03

<!-- whats-new
zh: 一个伙伴的问题，只有在它自己的对话里读到才算看过
en: A partner's question counts as seen only when you read its own conversation
-->

**Conversations**
- A question back from Ask me later starts its countdown only once you've read the conversation it is in. Before, reading another partner's conversation could start it.
- A routine counts its reports as read only in its own partner's conversation, so one nobody reads still pauses to ask.

## 0.1.156 - 2026-12-03

<!-- whats-new
zh: 别的伙伴说了新话，它那一行会留一个小点
en: A partner with new words leaves a small dot on its row
-->

**Partners**
- When a partner you aren't looking at says something that needs nothing from you, its row keeps a small quiet dot until you open its conversation. It is never counted: the numbers and the app badge stay for what needs you. On the phone the partners' faces in the bar carry the same dot. Thanks to kikko-me for the report.

**Notifications**
- Reading one partner's conversation no longer counts as having seen another partner's question, so that question's notification still reaches you.

## 0.1.155 - 2026-12-03

<!-- whats-new
zh: 把终端里正在用的 Claude Code 对话交给 Ducter 接着做
en: Hand the Claude Code conversation in your terminal to Ducter
-->

**Tasks**
- Hand it to Ducter: in a Claude Code conversation running in your terminal, say so and it runs ducter take, writing a short hand-over note (what it is doing, what it stopped, what comes next). When you close that conversation, Ducter carries it on as a task on the same computer, with the note as its brief, and says so in one line. If it is still open after a day, the wait ends quietly.
- Asking Ducter to carry on one of your conversations that is still open no longer tells you to close it first: one card offers Pick it up when you close it there. Past tasks offers the same.
- A very long conversation (200 MB and up) is carried on from its own latest summary, the hand-over note and its last turns, instead of reloading all of it.
- A hand-over meant to keep going, like a lead conversation that watches other work, lands in Looking after.

## 0.1.154 - 2026-12-03

<!-- whats-new
zh: 让伙伴帮你做一个新伙伴，连样子一起画
en: Ask a partner for a new one, drawn with a look of its own
-->

**Partners**
- Ask any partner for a new one, for example "make me a research partner, a clay owl". One task on an agent that can draw makes its figure and its file, and checks them as the partner kit does. When it's done you get one card with the figure in all six states, its name, what it looks after and how it talks. Add it puts it in your home and opens its conversation; Not now keeps the draft with the task, so you can ask for changes there. Nothing is added without your tap, and at the most partners a home can have the card says so instead of offering Add it.

**On the Mac and the web**
- Every find field's magnifier now sits on the line of its words, one small gap from them: Find a setting, Tasks, to-dos, Memory, Past tasks, Done for you, the command palette and the hand-over note. The small close mark on a chip sits the same gap from its words.

**Fixes**
- A JSON file a task showed or you sent is kept whole; before, its details were saved over it.
- Memory's find field draws its magnifier's handle at its angle again.

## 0.1.153 - 2026-12-03

<!-- whats-new
zh: 搬任务到另一台电脑，先确认那边接得住才动
en: A task moves to another computer only once that computer can take it
-->

**Tasks**
- Moving a task to another computer first checks that computer has the same repository (or can clone it), brings its branch up to date and makes its working copy, and only then stops the task where it was. If anything fails, nothing moves: the task stays where it was and you hear why in one line. Before, a move could guess a folder that wasn't there and leave the task failed on neither computer.
- Moving a task back to a computer that still has its working copy carries on there on the same branch.

**Looking after**
- Every N hours now runs around the clock, starting at the time you set. Before, an hourly routine started at 18:51 ran only until midnight each day.
- Routines that follow your time zone keep it across a restart of your Ducter.
- Asking to resume a routine that is on but quiet sets its clock again.

**To-do sources**
- A new review request isn't offered as a to-do while one of your routines already reviews that organization's pull requests. Otherwise its card says whose pull request is waiting for your review, and Review it starts a review that posts nothing by itself.

**On the phone and web**
- A partner wearing a figure of your own shows it from the first frame, not the pebble first, and its pictures aren't downloaded again each time. Thanks to kikko-me for the fix.

## 0.1.152 - 2026-12-03

<!-- whats-new
zh: 任务开得慢时会多等一会儿，再换个新会话接着做
en: A slow agent gets more time to start, then carries on in a new session
-->

**Tasks**
- When an agent is slow to pick up a task's last session, Ducter waits up to three minutes. If it still hasn't started, Ducter carries on in a new session of the same agent and model, with the task's brief, its saved progress and its last report, and says so once. It never switches agent or model by itself. The card says what happened: the agent took too long to pick up the last session on that computer.
- After you answer a card for a write (Go, Hold or Reply), the partner can ask for the same write again. Before, it was refused for good as already on a card. Thanks to kikko-me for the fix.

**Memory**
- Settings › Memory shows which Nowledge Mem space keeps the files Ducter saves. You can change it for files saved from now on; files already kept stay where they are.

**Settings**
- Where it runs uses the same words as Your devices: awake, asleep, can't reach.
- Looks are one set of tiles: the one in use is marked, a tap wears another, and one that can't be worn says why.

**On the Mac**
- In the / and @ lists, a click picks the row, and Tab or Enter keeps what you picked in an opened task. A long list scrolls freely. Thanks to HamsteRider-m for the fix.

## 0.1.151 - 2026-12-03

<!-- whats-new
zh: Mac 上也能用你自己做的伙伴样子了
en: Your own partner figures on the Mac too
-->

**Partners**
- The Mac app shows a partner's own figure from its figure folder, the same size as the built-in ones everywhere: the bar, the partner list, Settings and Tasks. A pose it has no picture for shows its resting picture with that state's mark.
- In Settings, How it looks lists your own figures first, by name, so you can switch to a built-in one and back. Thanks to HamsteRider-m for the partner kit.

**Memory**
- When the partner leaned on a past conversation you had with Claude Code or Codex, tapping its line shows the one or two lines it used and who said them. Don't show this again hides the line; the conversation stays in Nowledge Mem.

**Settings**
- To-do sources show one count per source, which opens its to-dos on Tasks.
- An account source that can't be reached says so once, on its own row, with Try again.
- On a phone, Settings has one way out.
- With a self-hosted Nowledge Mem, the note under Let them find me says what switching it off really does on your Mem's version.

**On the Mac**
- The selection stays highlighted while its right-click menu is open, and the menu's own items say 拷贝 and 全选 in Chinese. Thanks to HamsteRider-m for the report.

## 0.1.150 - 2026-12-03

<!-- whats-new
zh: 用 / 选的技能，到别的电脑上的任务也读得到
en: A skill you pick with / reaches a task on another computer
-->

**Tasks**
- A skill you pick with / for a task that runs on another computer now goes along in the task's words, so the agent there can follow it. Before, it got a path on this computer that it couldn't open. Only the skill's written instructions go, up to 16,000 characters; any scripts in it stay on this computer. A skill that computer has itself is used from there as before. Thanks to HamsteRider-m for the RFC.

## 0.1.149 - 2026-12-03

<!-- whats-new
zh: 换伙伴时消息和图片不再串到别的伙伴
en: Switching partners keeps each message and picture with its partner
-->

**Partners**
- Switching partners while a picture uploads, or switching back and forth quickly, keeps each message, picture and draft with the partner it was for. A message no longer waits forever, and one partner's conversation never shows under another. Thanks to HamsteRider-m for the report and the fix.
- Without asking works for every partner: a second partner's cards offer Always do this, and what you allowed holds whichever partner you said it to. Sending, paying and calling still ask each time. Thanks to kikko-me for the report and the fix.

**Tasks**
- A finished task whose pull request waits on a reviewer or on its next round no longer turns into a stop after 30 minutes. Waiting on CI is said only while its checks still run. Thanks to HamsteRider-m for the report.
- Antigravity can make pictures too. With Codex also there, Codex draws unless you ask for Antigravity. Thanks to HamsteRider-m for the fix.

**Your accounts**
- A write whose details the service itself would refuse gets no card. The partner fixes the details first. When a write fails on Go and the partner corrects it right away, the new card says so and the old one goes away. Thanks to kikko-me for the report and the fix.

## 0.1.148 - 2026-12-02

<!-- whats-new
zh: 最多八个伙伴，还能照伙伴文件做一个自己的
en: Up to eight partners, and make one of your own from a partner file
-->

**Partners**
- A home can have up to eight partners instead of four. Thanks to HamsteRider-m for asking.
- Make a partner from a partner file: its name, what it looks after, its colour, how it talks, how it works and the lines it could start with, checked by ducter partner check. ducter partner kit says what a partner file and a figure folder hold, for you or your agent to write. A figure of your own shows in its place, and a pose it has no picture for shows its resting picture with that state's mark. Your first partner keeps talking the way Settings and its memory of you say. Thanks to HamsteRider-m for the framework.

**Tasks**
- A code task on a computer that lost its agent can move to another computer: on your Go its branch is pushed and the task continues in that computer's copy of the repository. When the old computer can't push, Ducter says what would stay behind and waits for your second Go. Only a folder stays where it is.
- Ask the partner to put a task down and it is put down at once, without waking an agent that isn't there. Thanks to HamsteRider-m for the report.
- When an agent installed from a computer's page won't start, its row says so with the one fact that helps, such as the Node.js version it needs and the one that computer runs. Thanks to kikko-me for the report.

**Looking after**
- When a round finishes and asks you, the card says in one line what the round did, links to what it looks after, and keeps the evidence behind Details. Thanks to HamsteRider-m for the report.

**On the Mac**
- What you typed and didn't send, with its quotes and the message you were replying to, is still there after the app restarts, and each partner keeps its own. On the web, quotes and replies are kept too. Thanks to HamsteRider-m for the idea.
- Removing a quote while its note is open, or clearing the composer then, no longer closes the app. Thanks to HamsteRider-m for the report.
- Side by side, the columns no longer overlap the composer: each column sizes its own, the info panel stays with its task, and a narrow composer keeps Send in view. Thanks to HamsteRider-m for the fix.

## 0.1.147 - 2026-12-02

<!-- whats-new
zh: 自己部署的 Mem 上，和其他 agent 对话更稳了
en: Talking with other agents on a self-hosted Mem is steadier
-->

**Your agents and Nowledge Mem**
- On a self-hosted Nowledge Mem (Local Bridge), Ducter now follows what Mem itself says it can do, checked against a real Mem 0.10.127 server: it reads every Space you share, waits and watches where that is safe, and shows when your messages were read.
- Your other computers connected to the same Mem server now show by name, and each computer's connection carries its own name.
- A reply sent in the wrong Space, or a send whose request was reused with other words, is said plainly as not sent, instead of waiting as if it might have gone.
- When the Mem server's agent messaging is turned off, Ducter says so with Mem's own words, and Look again tries once more after it's turned on. Thanks to hawkingrei for asking for self-hosted Bridge.

## 0.1.146 - 2026-12-02

<!-- whats-new
zh: 任务里的 / 马上出来，技能一个不少
en: / in a task opens at once, with all your skills
-->

**Tasks**
- Typing / in a task opens the list at once, with Ducter's actions, the agent's own commands and your skills (Claude Code's as /name, Codex's as $name). Before, it could wait about 20 seconds and then show only /model and /effort. The list fills in behind what you see without moving your selection, and it is remembered across restarts.
- A task that started from content you didn't write (an email, a web page, someone else's message, another agent's message) asks you before it pushes a branch or opens a pull request, and says why in one line. A standing go doesn't skip it. When you say Go, Ducter pushes the task's own branch itself.

**To-dos**
- New to-dos still show in Tasks right away, but the conversation gets at most one to-do card at a time, a few hours apart, three a day, instead of a card every few minutes.
- What can't wait comes at the next quiet moment anyway: a pull request waiting for your review, an issue or pull request that mentions you, an Obsidian line due today or tomorrow. Review requests now reach the conversation at all.

**Agents**
- DeepSeek Harness installed from a computer's page now runs under Ducter's own Node, so it works on a computer whose own Node is older. Thanks to kikko-me for the fix.

## 0.1.145 - 2026-12-02

<!-- whats-new
zh: 任务的提问也能回复和引用了
en: Reply to and quote a task's question
-->

**The conversation**
- A task's question, inside the message that follows that task, can now be replied to and quoted like any other message: swipe or long-press it on the phone, hover or right-click it on a computer, or select its words for Quote. A reply or quote uses the words your partner showed and keeps the files the task attached. Pictures can be swiped and long-pressed too. Thanks to HamsteRider-m for the careful report.

**Tasks**
- Agents that don't work on web pages, like Antigravity, now say so beside Use it for tasks in Settings › Partner and on Your devices.
- Turning off the last agent that can work on web pages says so right there, and names the agents to turn back on.
- When a web-page task can't start, the message is in your language and names exactly which switch brings web pages back. Thanks to HamsteRider-m.
- When a task moves to another computer or agent, the session it left can no longer report for it or change it, and a computer that comes back is told to close that session instead of letting it run on.

## 0.1.144 - 2026-12-02

<!-- whats-new
zh: 每个伙伴可以有自己的任务 agent，Antigravity 也能看守和定时了
en: A task agent per partner, and Antigravity runs on its own
-->

**Your partners**
- Settings › Partners › a partner › Tasks go to: pick the agent that partner's new tasks start on. A task you name an agent for, or a rule for that kind of work, still comes first, and each task says whose default it followed. Thanks to kikko-me for the idea.

**Antigravity**
- Google's terms now allow Antigravity's own command line to be used by another program, so Antigravity works like the other agents: it can wait, check back, run a routine or look after a pull request. Ducter reads its quota through that same command line and never reads the sign-in it keeps.

**Your devices**
- An ACP agent is added on the computer it runs on: Your devices › that computer › Add an AI lists the ACP agents found there, next to the agents you can install. Other computers find, add and run their own. Plugins no longer lists agents.

**Memory**
- When a Nowledge Mem plugin needs an update, Update on Overview does it right there, with the same ask as on Memory. Any link in Settings that points at a row lands on that row instead of the top of the pane.

**Connections**
- Without asking now covers writes through a connection: after a write, Always do this lets that one action on that one connection go ahead next time, and your partner tells you once it is done. Anything that sends to people still asks, and each write is in Done for you, ready to take back. Thanks to kikko-me for the idea.

**Tasks**
- An answer that can't reach its task, for example because the agent went missing on a worker, is never lost: the task shows it didn't work out, your partner says so once, and Try again delivers the same answer when the agent is back. Thanks to HamsteRider-m for the careful report.

## 0.1.143 - 2026-12-01

<!-- whats-new
zh: 在插件里就能添加你的 ACP agent
en: Add your ACP agent right from Plugins
-->

**Your own agents**
- Settings › Plugins now always shows ACP agents, with Add an ACP agent. Ducter lists the ones it finds on this computer (Gemini CLI, goose, Qwen Code and others), each with the exact command it would run, and you can also add one by its command or from a folder. Finding one never runs it, and nothing runs until you turn it on.
- An ACP agent's own slash commands now show under / in its task, exactly as the agent announces them.
- Agents that speak the first version of ACP now start correctly.

**Morning notes**
- Something you already had researched and reported no longer comes back as untouched, and a shared link counts as the same thing. Thanks to HamsteRider-m for the careful report.
- Replying to a find in a morning note settles it.
- Only one Ducter writes the morning note for a data folder, so an update can't send it twice or lose what the first note found.
- Dates in a note are all in your own time zone.

**The conversation**
- Your partner gets the state of your computers, apps and tasks only when something changed, so a long day's conversation grows more slowly.
- After a long conversation starts fresh, a long message of yours keeps both its start and its end, and when your words don't all fit, long pastes make room before your short rules do.

**Reading documents**
- Markdown on the web and phone now draws diagrams written in Mermaid, right in Ducter and only when a page has one. It also shows strikethrough, and a Markdown file in a task's Files opens formatted, with Show source a tap away. Thanks to HamsteRider-m.

**Phone**
- The back button at the top of Tasks and of an opened task takes you straight to the conversation, instead of bouncing back into a task on Android. Thanks to HamsteRider-m.

**Settings**
- Plugins fills the window on a wide screen, like every other pane.

## 0.1.142 - 2026-12-01

<!-- whats-new
zh: Mac 上也能引用对话和点选页面了
en: Quote and Point arrive on the Mac
-->

**The conversation**
- On the Mac, select words in any message and right-click: Quote is the first item. Each part becomes a numbered chip in the message box with a short note of its own, up to eight from different messages, and your partner answers them one by one. Thanks to HamsteRider-m for the idea.

**Tasks**
- On the Mac, the Browser page of an opened task has Point: click a spot on the live view and it becomes a chip in the task's message box, without clicking the page or interrupting the task. The next message sends the chips with the page each came from.

## 0.1.141 - 2026-12-01

<!-- whats-new
zh: 用 Mem 云端时，改记忆和忘掉都正常了
en: Editing and forgetting memories works on Mem cloud
-->

**Memory**
- On a Nowledge Mem cloud store, your answers to the memories Mem is unsure about are taken again, including "Handle all as suggested". Thanks to kikko-me for the fix.
- Correcting a memory on a cloud store now leaves exactly one memory with your new words, instead of two. Forget works where the store can delete; where it can't yet, Settings says so plainly, and never that Mem can't be reached.

## 0.1.140 - 2026-12-01

<!-- whats-new
zh: 你自己的 ACP agent 也能接活了
en: Your own ACP agent can take tasks
-->

**Your own agents**
- A local agent that speaks the Agent Client Protocol can now run tasks in Ducter. Add it as a plugin; before it runs, Ducter shows exactly what it starts, which settings and secrets it gets and how it talks, and nothing runs until you turn it on. It then appears wherever you choose who does a task, with ACP's own clay coin when it has no icon of its own.
- Ducter talks to it directly and agrees the protocol version with it. If the agent can't do something (resume, answering mid-turn), the task says so plainly. Anything it asks permission for still waits for you.

**The conversation**
- After a long conversation starts fresh, your partner keeps more of what you said word for word. A very long message is kept up to its first 600 characters, with the rest one step away.

## 0.1.139 - 2026-12-01

<!-- whats-new
zh: 伙伴页分三层，外观能直接看到效果
en: Partner reads in three steps, and looks show themselves
-->

**Settings**
- Partner reads top to bottom in three steps: who your partner is and how it talks; then one card for what it thinks with and one for who does the tasks, each opening in place; then More, which holds the rules and records that only matter once you use AI agents of your own. A new home doesn't see More at all.
- Each partner is one row; tap it to change it. How much quota is left is said once, on who does the tasks.
- In Plugins, every look shows a small conversation in its own colours before you install it.
- Import lists the apps it can bring conversations in from. Chat apps, accounts and passwords are shorter and line up on one edge.

## 0.1.138 - 2026-12-01

<!-- whats-new
zh: 手机上打字更像原生 app
en: Typing on the phone feels like a native app
-->

**iPhone, iPad and Android**
- Typing no longer shows the browser's ‹ › Done bar above the keyboard.
- The status bar follows the look you chose, not the phone's light or dark setting, so the time and battery always read on Ducter's paper. On Android the bar icons follow it too.
- Sending a message and flipping a switch give one light tap.

## 0.1.137 - 2026-12-01

<!-- whats-new
zh: 一眼看到哪台在收 agent 的消息
en: See which computer reads your agents' messages
-->

**Agent messaging**
- Under Nowledge Mem, Agent messaging now says when the last message from your agents arrived. If two computers both read the same messages, or messages sit where nobody reads them, it says so once, with the one fix.
- `ducter check run bridge-health` reads the same, without changing anything.
- On a Nowledge Mem server of your own or the Mem app, your own agents are now recognised as yours (they can hand work to Ducter, not just ask), and each is named by its own name instead of an id.

## 0.1.136 - 2026-12-01

<!-- whats-new
zh: 设置更好找，更新只说一次
en: Settings opens on what needs you, and an update is said once
-->

**Settings**
- Settings opens on what needs you, with every pane one tap away. On a wide browser window it now looks like the Mac app: a sidebar of panes beside the page, and the conversation behind it is no longer dimmed.
- An update is said in one place, with one Update button: About on the Mac, Your devices on the web. A computer that can't be updated from here shares one line to run, shown once, and that line is easy to read in dark mode.
- How much each AI agent used this week is now under Partner, and says each agent's share in words, so it can't be mistaken for quota left.
- The words are one voice throughout: Ducter speaks as itself, buttons say View, Install, Preview, and Notifications asks how long the budget should last.

**Memory and Agent messaging**
- When Nowledge Mem already says where your notes go, Ducter uses that place without asking. Agent messaging says it in one line, with Switch place behind it, and choosing a place is no longer a to-do on the Overview.

## 0.1.135 - 2026-12-01

<!-- whats-new
zh: 只在你用的几种语言里认，说一声就换
en: Ducter picks only among the languages you write in
-->

**Conversation**
- Ducter now picks only among the languages you write in, so a short or unaccented line stays in your language instead of turning into a neighbour (Portuguese no longer becomes Spanish). They are guessed from what you write, or set in Settings › Replies in › Languages I write in.
- Saying "keep this conversation in Portuguese" (or any language) now sets the reply language, and a task's summary in any of your languages is never held back or rewritten. Thanks to felladrin for the report.

## 0.1.134 - 2026-12-01

<!-- whats-new
zh: 换人做时，电脑醒了立刻能选
en: Switch who does it follows a computer that wakes up
-->

**Tasks**
- With Switch who does it open, a computer that comes back is offered at once, instead of still saying it waits until that computer is back. Thanks to HamsteRider-m for the fix.

## 0.1.133 - 2026-12-01

<!-- whats-new
zh: Ducter 用浏览器更稳，不会点错
en: Ducter's browser is steadier and never clicks blind
-->

**Tasks in the browser**
- A click only goes through on a button that is shown, enabled and on top; when something covers it, the task is told what to close first. Typing is read back, so a field that didn't take the text is caught.
- Every click, type and scroll tells the task what happened (a new page, a new tab, a download, a pop-up) and what it sees now.
- Pop-ups a page opens on its own (alerts, confirms) are dismissed safely; a confirm is never accepted for you.
- The numbers a task uses to point at things on a page can't be changed by the page, and parts inside embedded frames and components can be read and clicked.

## 0.1.132 - 2026-12-01

<!-- whats-new
zh: 重试成功后，旧的失败任务会自己收起
en: A failed run is put away once its retry works
-->

**Tasks**
- When a routine's run fails before doing anything and its retry then works, the failed run is put away instead of staying under Needs you. The same holds when a new task is opened to replace a failed one. Failed runs from before this release stay for you to clear. Thanks to HamsteRider-m for the precise report.

## 0.1.131 - 2026-12-01

<!-- whats-new
zh: 已经登录时，一次性验证码卡片不会自己关掉
en: A sign-in code card stays up when you were already signed in
-->

**Tasks**
- When a task signs in again to something you're already signed in to (one more permission, another account), the sign-in card with its page and code now stays until that sign-in is really done, instead of closing by itself after a few seconds. Thanks to kikko-me for the report and the fix.

## 0.1.130 - 2026-12-01

<!-- whats-new
zh: 任务给你看的文件，一定会到对话里
en: Files a task shows you always reach the conversation
-->

**Conversation**
- A file a task shows you now always reaches the conversation, once: a draft in a progress report, a second result, or one from a task still watching a PR. Before, these stayed only on the task's own page. Thanks to kikko-me for the report and the fix.

## 0.1.129 - 2026-11-30

<!-- whats-new
zh: 左滑回复任意消息和任务卡片
en: Swipe left to reply to any message or task card
-->

**Conversation**
- On the phone, swipe left (or right, as before) on any message to reply to it. Each task card under a message is its own reply target now: swipe it, and your reply goes straight to that task; a card waiting on one question answers it. On wide screens and the Mac, task cards have the reply button and a right-click Reply. Thanks to HamsteRider-m for the precise proposal.

**iPhone and iPad**
- Coming back to the app after a while away, the pictures at the top show at once, even with no network, instead of staying blank until the home answers.

## 0.1.128 - 2026-11-30

<!-- whats-new
zh: 手机更像原生 app，插件能回到上一个版本
en: The phone feels native; plugins can go back a version
-->

**Phone**
- No more accidental zoom: pinch and double-tap no longer zoom the app, and a zoomed page resets itself.
- Buttons, labels and headings are no longer selected by a long press; messages, code and documents still are.
- The page no longer stretches past its edges, and with no network the app shows your last screen at once instead of a blank or an error page.
- A button tapped while offline comes back after 15 seconds and says so, instead of spinning and acting much later.
- The conversation never scrolls sideways; long buttons and choices wrap inside the column. Thanks to HamsteRider-m for the exact report.

**Plugins**
- An update keeps the version before it: Go back to the previous version is on the plugin's menu, and `ducter plugin rollback`. An importer whose new version fails says so, with the way back.
- `ducter plugin dev <folder>` wears a look from your own folder and re-skins every window on each save.
- `ducter plugin new importer`, `plugin check` for importers (with `--stream` to run it in the sandbox), and `plugin list` shows looks too.

## 0.1.127 - 2026-11-30

<!-- whats-new
zh: 选几段话引用，一起说清要改哪
en: Quote several parts, say what to change in one go
-->

**Conversation**
- Select words in any message and tap Quote: each quote becomes a numbered chip with a short note in your message, up to eight, across messages, and your partner answers them one by one. On the web and the phone; the Mac comes next.

**Plugins**
- The plugin shelf now picks up plugins added to a repository after you first looked, and shows their updates.
- A new guide, Make a plugin, walks through a look and an importer from the first command to publishing.

**Under the hood**
- Updated the agent runtime layer (OAR 0.141.3); Antigravity is checked up to 1.5.20.

Thanks to HamsteRider-m for the idea behind quotes in this release.

## 0.1.126 - 2026-11-30

<!-- whats-new
zh: 更新不会再卡在旧版本里
en: Updates never get stuck on an old copy
-->

**Updates on the Mac**
- The previous version Ducter keeps for rolling back is no longer an app you can open by accident. Only the installed Ducter can update itself or start your home; an old copy says so and opens the installed one.
- A failed update waits before it tries again instead of looping, and leftover update folders are cleaned up on the next start.

**Handing work over**
- The note you write when handing several to-dos over takes / for your agents' skills and @ for references, like New task.

**Point**
- Point now works on the live page in a task's Browser view, on the web and the phone. Your taps never reach the page.

Thanks to HamsteRider-m for the precise updater report in this release.

## 0.1.125 - 2026-11-30

<!-- whats-new
zh: 你早先说的话，伙伴一直记得原话
en: Your partner keeps your earlier words, word for word
-->

**Your partner**
- In a long conversation, what you said earlier comes back to your partner word for word whenever it starts fresh, so rules you set an hour ago still hold.

**Windows**
- A Ducter worker on Windows that stops unexpectedly comes back within about 10 seconds, and your agents run at normal priority. If you set it up before, run `ducter service install --worker` once after updating.

## 0.1.124 - 2026-11-30

<!-- whats-new
zh: 自己的 Nowledge Mem 服务器也能互发消息
en: Agent messaging on your own Nowledge Mem server
-->

**Agent messaging**
- On your own Nowledge Mem server, Bridge works once this computer's nmem is 0.10.126 or newer; Settings names your server and walks you through it. A message whose sending was uncertain is retried exactly, so it arrives once.

**Proactive**
- The monthly amount Ducter spends reading your accounts is now yours to set, 4M by default. When it runs out, urgent mail still gets through, you're told once with a way to raise it, and the next month catches up on what waited.

## 0.1.123 - 2026-11-30

<!-- whats-new
zh: 每个问题都带上来龙去脉
en: Every question shows how it got here
-->

**Conversation**
- A question that needs you carries one line of how it got here: what you first said, and how many steps followed. Open it for the short timeline, or show only that subject in the conversation.
- When your answer isn't right under its question, it says which question it answered.
- The jump-to-latest button never covers words any more.

**Tasks**
- One request leaves one card, never extra "not started" or cancelled lines.
- A report whose files didn't all reach you says which ones are missing, and never claims they are attached.
- A person's decision is only ever answered by you or your partner's own words, never by automatic news.

**Apps and Point**
- Point picks several things with a drag, and a pin can be removed one at a time or all cleared. The page itself can no longer send for you: Done puts the pins in your message and you send it.

**Getting started**
- On first run you can say your Ducter lives on another computer, with no AI sign-in and nothing started here.

**Settings**
- Plugins is calmer: looks in one even grid, importers as rows, and a head that says what you use and what's left.

Thanks to HamsteRider-m for the fixes and Point work in this release.

## 0.1.122 - 2026-11-30

<!-- whats-new
zh: 打开就是你选的样子，设置更清爽
en: Opens in your look, and calmer Settings
-->

**Looks**
- Ducter opens straight in the look you chose, on the Mac, the web, iPhone and Android, with no flash of the default paper first.

**Settings**
- Chat apps you haven't connected sit together as rows under You can also connect, each with who can read what you say there.
- To-do sources keep their filters behind one row, notes are said once, and switches and choices line up with the words above them.
- Import's empty card points to the Plugin marketplace.

Thanks to kikko-me for the first-frame fixes in this release.

## 0.1.121 - 2026-11-30

<!-- whats-new
zh: 打开任务就在最新处，伙伴的脸各是各的
en: Tasks open at the latest, each partner shows its own face
-->

**Tasks**
- Opening a task lands on its latest messages, or where you left off if you had scrolled up, on finished tasks too; Jump to latest is there whenever you're away from the end. On the Mac too.

**Partners**
- On a phone, a partner's page shows its own face first, and every partner mark draws that partner, never cropped.

Thanks to HamsteRider-m for the reading-place fix in this release.

## 0.1.120 - 2026-11-30

<!-- whats-new
zh: 每个伙伴都会主动说，点了立刻有回应
en: Every partner offers, and every tap answers at once
-->

**Partners**
- Each of your partners now offers things from its own work, in its own conversation. Your daily limit and the morning notification stay one, shared by all of them.

**Everywhere**
- A button you tap shows it is working at once, the other buttons on that item wait, and a second tap does nothing. If it fails you see why in one line and can tap again.
- Stopping a task answers right away instead of after a second or two.
- Long labels stay inside their column instead of running under the next one.

**For contributors**
- Tests clean up their temporary folders even when interrupted, and never reach the network.

## 0.1.119 - 2026-11-30

<!-- whats-new
zh: 答了就算数，看守的每一轮都看得见
en: An answer counts at once, and every round shows
-->

**Tasks**
- When you answer a task's question, it leaves your to-do count at once and the card says it's working; no thinking dots and no stale status after you answer.

**Looking after**
- A Keep runs on one clock: each round starts on schedule and ends when it reports, so the page no longer fills with skipped rounds. Repeated skips fold into one line, and a question already shown above is not repeated below.

**Memory**
- A memory you corrected says when, and opened, shows what it said before and who wrote it, read from Nowledge Mem.

## 0.1.118 - 2026-11-30

<!-- whats-new
zh: 记下和想起，在聊天软件里也看得到
en: See what was remembered in your chat apps too
-->

**Chat apps**
- After a reply in Telegram, Slack, Feishu, WeChat, DingTalk or WeCom, you see what your partner just noted or recalled, as one quiet line that never rings twice. The command line shows it as a dim line.

**Tasks**
- When no agent can take a task, your partner says why in one plain line instead of listing every agent on every computer.
- If your partner opens the task another way in the same turn, no stale failure is left above it.

Thanks to HamsteRider-m for the fix in this release.

## 0.1.117 - 2026-11-30

<!-- whats-new
zh: 想起错了，当场就能改
en: Fix a memory right where it comes up
-->

**Memory**
- When your partner recalls something wrong, tap Fix on the card that shows what it recalled, correct it in place, and Nowledge Mem keeps the new version.
- If Mem refuses the change, the memory stays as it was and the card says why.

**Settings**
- Every pane got a pass: an update card says each reason once, a page you opened has one way back, and an idle computer says Ready.
- Buttons inside cards line up with the words above them.

## 0.1.116 - 2026-11-30

<!-- whats-new
zh: 在预览里点出要改的地方
en: Point at what to change in a preview
-->

**Tasks**
- When you continue a finished task, your partner tells you again when the next round is done.
- A new task's card links to what you just said, not to a message from long ago.

**Workbench**
- In a task's Preview, turn on Point, pin the spots on the page you want changed with a short note each, and send them to the task in one go.

Thanks to HamsteRider-m for the fix and the idea in this release.

## 0.1.115 - 2026-11-30

<!-- whats-new
zh: 在 Mem 里挑你的 agent 找你的地方
en: Pick where your agents reach you in Mem
-->

**Memory and your agents**
- When your Nowledge Mem has several places only you can see and none is marked as the default, Settings lists them so you can pick one, instead of saying you have none.
- Each place shows one fact that tells it apart, and your pick is remembered; if it disappears, Settings asks again.

Thanks to HamsteRider-m for the report.

## 0.1.114 - 2026-11-30

<!-- whats-new
zh: 任务列表清爽了，/ 里有你的技能
en: A calmer task list, and your skills under /
-->

**Tasks**
- The list is one quiet toolbar: one Filter with its count, Clear and Save as view only while a filter is on, and the shortcuts behind ?.
- Columns show only when the rows differ; a PR and its checks are one cell, and titles get two lines.
- With a filter on, the counts and your partner's line speak of what is shown.
- A task you put down leaves Tasks at once, with Undo, and stays in Past tasks.

**/ and @**
- In a task on another computer, / lists the skills and commands that computer really has.
- New task has / and @ too, for the agent and computer you picked.
- A skill an agent has no command for is offered as a skill reference, never as a fake command.
- A command you type first stays first, whatever Ducter adds to the message.

**Your apps**
- Point at part of an app, pin a few spots with a short note each, and send them in one go.

**Your partner**
- After a write you approved, your partner can answer from what the service actually returned.

**Updates**
- A self-update keeps downloading on a slow connection as long as bytes arrive, and resumes where it stopped.
- Windows console output shows Chinese and other text correctly.

Thanks to HamsteRider-m and kikko-me for the reports behind this release.

## 0.1.113 - 2026-11-29

<!-- whats-new
zh: 新建任务时选模型更清楚了
en: Pick a task's model in plain sight
-->

**New tasks**
- Once you pick an agent, its model and thinking effort sit right under it, with the models it has on that computer.
- Your own pick is marked and remembered for next time; the suggested one is marked once.
- A model that computer doesn't have stops the task with the list it does have; a model the agent won't take is said on the task, never swapped quietly.

**Settings**
- Memory says where Nowledge Mem really is: Mem Cloud, your own server, or this computer.
- Import, Memory and your partner say less twice and show what to do when there's nothing yet.
- Plugin cards line up, rows keep their buttons beside them on a phone, and an update has one place to tap.

## 0.1.112 - 2026-11-29

<!-- whats-new
zh: Windows 电脑上的文件链接点开就能看
en: File links from a Windows PC open
-->

**Computers that do tasks**
- A file a task on a Windows PC links to opens in Ducter's viewer, from the Mac app and the web.

**Memory**
- The button on a task's recalled memories now says what it does: Correct this memory.
- A Nowledge Mem on your own server is told apart more reliably on both apps.
- Nowledge Bridge on a self-hosted Mem uses one context per Space, as Mem does there.

**Calendar**
- Free times now include the open hours before a late meeting, not only after it.

Thanks to umer-2k1, HamsteRider-m, Xyloslabs and hawkingrei for this release's fixes.

## 0.1.111 - 2026-11-29

<!-- whats-new
zh: Windows 电脑能自己更新了
en: Windows PCs update themselves
-->

**Computers that do tasks**
- A Windows PC updates itself like a Linux server: from Settings, with Update all and at night.
- A computer that can't be updated from here says why, with the one line to run on it.
- New tasks offers only the AIs on the computer you pick, and shows how to add the rest there.

**Memory**
- Ask what Ducter remembers about you, and its answer leads to the whole list in Settings.
- A Nowledge Mem you run on your own server is shown as yours, never as on this computer.
- With Nowledge Mem signed out, Memory asks for the sign-in first, then plugin updates.

**Settings**
- Install cua-driver installs it right here, after showing you what will run.
- Your apps' empty page takes your own words, beside the three examples.

## 0.1.110 - 2026-11-29

<!-- whats-new
zh: Intel 的 Mac 也能用 Ducter 了
en: Ducter on Intel Macs
-->

**Intel Macs**
- Ducter now runs on a Mac with Intel as well as Apple silicon, on macOS 13 or later. Each has its
  own download; the install line and the app's updates pick the right one for your Mac.
- Ducter's own Android phone still needs an Apple silicon Mac, and says so.

**The site and docs**
- Every page says where Ducter lives (a Mac or a Linux server) and what can do tasks for it (a Mac,
  a Linux machine or a Windows PC, in preview).

## 0.1.109 - 2026-11-29

<!-- whats-new
zh: 钉钉和企业微信里也能找到你的伙伴
en: Your partner in DingTalk and WeCom
-->

**Chat apps**
- DingTalk and WeCom join the chat apps: your partner in your own bot, the same conversation as in
  the app. Two pastes each in Settings, Chat apps; no public address needed, and only your own
  direct messages are read.

**Fixes**
- A finished task's result links its pull request once.

## 0.1.108 - 2026-11-29

<!-- whats-new
zh: 0.1.107 的全部内容，Linux 和 Windows 包也发出来了
en: Everything in 0.1.107, now with the Linux and Windows downloads
-->

**Fixes**
- 0.1.107's release stopped before its Linux and Windows downloads; this one carries them.

## 0.1.107 - 2026-11-29

<!-- whats-new
zh: 几个任务并排看；Windows 电脑也能干活；设置更细致
en: Tasks side by side; a Windows PC can do tasks; finer Settings
-->

**Tasks side by side**
- Open a task beside the one you're in: ⌘-click it, or Open beside in its menu. Two or three stand
  side by side on a wide window, each with its own head and box; closing one never stops it.
- A merged pull request is never offered for merging again.

**A Windows PC can do tasks (preview)**
- Add a computer now offers A Windows PC with its PowerShell line; tasks run there with your
  own agents. Off a Mac, the keys shown say Ctrl and Alt (#270, thanks @HamsteRider-m).

**Settings**
- Feishu / Lark has its own mark; Memory's empty state no longer looks like a question; a few
  lines stay whole on a phone.

## 0.1.106 - 2026-11-29

<!-- whats-new
zh: 任务里看得到干活本身；插件市场；理成一份真能理好
en: A task shows the work itself; a plugin market; Keep one now works
-->

**A task shows the work**
- What Ducter tells a task is one quiet line in your language; a result is one card with its PR,
  checks and changes; turns that only confirm again fold away. Agents no longer talk about
  reporting to Ducter.
- A coding task's head is its pull request, with the one next step; the box shows which agent,
  model and effort you are steering, and warms when the context is nearly full.
- Every project has a ＋ for a new task there, already set up. One repository is one project.

**Plugins**
- Settings, Plugins is a market: looks and importers on their own shelves, each card showing the
  work itself. Try a look on the whole window for ten seconds before you keep it.

**Fixes**
- Keep one Nowledge Mem finds which copy to remove; if it can't, the row says why.
- A write a second partner prepared now tells it when it ran, and a partner woken by passed
  words answers as itself (#267, #268, thanks @kikko-me).
- The List keeps saved views on every board, says what a batch skipped, and works on a phone.

## 0.1.105 - 2026-11-28

<!-- whats-new
zh: 设置左边的列表在矮窗口里能滚动了
en: The Settings list scrolls in a short window
-->

**Fixes**
- On the Mac, the list of Settings panes scrolls when the window is shorter than all of them, so
  the last panes are never cut off; a pane opened from Find scrolls into view.

## 0.1.104 - 2026-11-28

<!-- whats-new
zh: 可以换一套外观；每周看看我注意到但没说的；设置更顺手
en: Install a new look; a weekly look at what I noticed; smoother Settings
-->

**Looks you can install**
- Settings, Plugins lists looks beside Ducter's own Pebble. A look is only colours, corners and
  feel, for light and dark; it reads nothing. Midnight is the first, and Back to Pebble is one tap.
- Plugin makers get ducter plugin new theme and ducter plugin check.

**What I noticed and didn't say**
- Once a week the morning note offers one quiet line: what Ducter noticed and kept to itself. Mark
  each Should have said it or Shouldn't have said it; Ducter says more of a kind only after your
  marks show it helps. ducter proactive review shows the same list.

**Settings**
- Plugins and Import open with what you have, read like the other panes and fit a phone.
- Your details shows name, email and phone apart; a phone that never connected says so.

## 0.1.103 - 2026-11-28

<!-- whats-new
zh: 插件可以从插件仓库带进来；找设置；连上 Mem 一步一步来
en: Plugins from plugin repositories; Find a setting; Mem set up step by step
-->

**Plugins**
- Settings, Import lists what plugin repositories offer, beside what you already brought in. The
  official repository is always there and you can add your own. Lody now comes in as a plugin.
- A plugin reads only what it says it reads, in a sandbox, and asks before anything it would do
  online. One nobody has checked for you asks a second time.

**Settings**
- Find a setting: type a few words at the top of Settings and go straight to the switch or row.
- Memory walks you through connecting Nowledge Mem step by step, and says how many steps are left.
- A connection says what is true: checking, connected, or what is missing, with Try again on
  every source that isn't ready.

**A truer conversation**
- Asked when a PR can merge, your partner's first answer already gives its reviews and checks.
- A task's waits and claims are facts on its card, not messages of their own.
- The Tasks head names failed tasks as failed, and fixed words like Not in a project wrap instead
  of being cut.

## 0.1.102 - 2026-11-28

<!-- whats-new
zh: 新待办等安静时再问；任务有了列表视图；每件事只有一个状态
en: New to-dos wait for a quiet moment; a List view for Tasks; one state per task
-->

**A quieter conversation**
- New to-dos from your sources come as one card when you're not mid-conversation, held in quiet
  hours; the card asks once with the count and lists each by its title. Lines name their subject
  in words, a record of what was done reads as done, and the same line isn't said twice.

**Tasks for builders**
- Every task has one state, worked out once: working, needs you (with what it waits for),
  waiting (on what), stopped, done or failed. The counts, the Dock, the phone and your partner all
  read the same one. A PR shows once, under whoever looks after it.
- A List view from 8 tasks on: one row per task with its project, computer, agent, age, last step,
  PR and CI; keys (j/k, x, ⌘A), bulk end, pause, continue, move and reassign with Undo, and saved
  views.

**Fixes**
- Claude Code signed in with an API key or gateway token kept by Ducter counts as signed in, and
  is shown as paid by use (#260, thanks @IceCodeNew).

## 0.1.101 - 2026-11-28

<!-- whats-new
zh: 一件事一张卡；看守会自己结束；能把别的 app 的对话带进来
en: One card per task; Keeps end themselves; bring in your other apps' conversations
-->

**Quieter conversation**
- A task's updates now revise one card under the message that started it, instead of a new
  message each time. Your partner speaks for it only when it needs you, when it first fails, and
  once with the final result.
- A task that asked another agent something over Bridge says who it is waiting on; if no answer
  comes in two hours, you hear it once.

**Keeps**
- A Keep says when it ends, how many rounds it has run and for how long, and ends by itself when
  that holds. After six rounds with nothing new it asks you once. 别看了 / stop ends it.

**Tasks**
- Projects are your repositories: one row each across computers, names on one line, the busiest
  and the ones waiting on you first.

**Bringing your past in**
- Settings › Import brings conversations from Lody into Past tasks, read only, after you say yes
  once. `ducter import` reads the ducter-import/1 format for any other app (#261).

**Fixes**
- Go on a write your second partner staged now runs it, in its own conversation; every staged
  connection write runs once on Go and can't be staged twice (#257).
- Calendar events use your current time zone; a day with no hour is an all-day event.
- Fixing or forgetting a memory waits for Nowledge Mem to say yes, and a correction replaces the
  wrong memory.

## 0.1.100 - 2026-11-28

<!-- whats-new
zh: 每条消息自己说清是哪件事；日历卡片重画；微信能换伙伴
en: Each line names its work; new calendar cards; switch partners in WeChat
-->

**Truthful lines**
- Your partner says a task is working only while a turn is really running, never twice about the
  same pull request, and "Fixed in" only for that item's own merged pull request.
- When a watched repository cannot be read on this computer, Ducter reads it on one that has gh,
  and says so plainly when none can.
- A stalled job no longer asks a bare "stop?": your partner wakes with the facts and says what it
  is and what changed.

**Chat apps**
- In WeChat, Telegram or Slack you can ask for another partner by name and the chat stays with
  them. With several partners, each reply shows who is speaking.

**Cards**
- Calendar cards show the date as a leaf with the time and place on their own lines; a cancelled
  event is struck through. Sending a file, a call and the other common cards each have their mark.
- A question that needs a file shows the file on the card (#254).

**Settings**
- After you change a setting your partner says it once in one line; removing something asks first.
- The panes are tidier, and on a narrow window Settings opens full height.
- Nowledge Mem shows one clear state: connected, signed out, or not set up, with the one step to fix it.

**Brand**
- Square-cornered favicon, a new README and a sharper share image.

## 0.1.99 - 2026-11-27

<!-- whats-new
zh: 交给任务一按就走，不再卡住；手机上的提示更短；网站更整齐
en: Handing to-dos over answers at once; shorter hints on a phone; a tidier website
-->

**Handing work over**
- Go in the hand-over sheet answers at once: the sheet closes, the group appears in Tasks, and the
  slow work (reading the issues, finding the folder, opening the tasks) carries on behind it. If
  something fails afterwards, the group's card says why and the to-dos go back on your list. With
  no connection, the hand-over waits on the device and goes when it is back. On the Mac too.
- The fields' hints are short enough for a phone and no longer name someone else's computer.

**Website**
- The chat apps are a card of their own beside the devices, each with its mark; the phone picture
  no longer cuts a line in half; con is in the footer.

## 0.1.98 - 2026-11-27

<!-- whats-new
zh: 合并的 PR 自己收尾；Dim 能用了；折叠屏能铺满；网页更整齐
en: Merged PRs close their own loose ends; Dim runs; foldables fill the screen
-->

**Closing the loop**
- When a pull request or issue Ducter holds merges or closes, everything about it settles by
  itself: the task is done, the hand-off ends, the item leaves its Keep and its waits stop, even
  for pull requests Ducter never watched. Ducter reads their real state on start and hourly, and
  your partner says it once in one line. Finished tasks stuck in 在做 or 等结果 are put right once.

**Agents**
- Dim takes tasks. Add it from a computer's card, and your partner can name it when it starts one.
- A helper is any standing address for one kind of work: issues, mail, pull requests.

**Phones and tablets**
- On a foldable unfolded flat, Tasks can take the whole screen again, with the same arrows and ⌘2.
- A task's header beside the conversation has one way back, one ⋯ for its actions and one fill,
  every button at least 44 points.

**Look**
- To-do sources keep their action inside the card, task titles end at a whole phrase, terminal
  output draws progress bars as one line, and an app's card shows once instead of after every fill.

## 0.1.97 - 2026-11-27

<!-- whats-new
zh: Cursor 能用了；等结果的数对了；看守归对伙伴；搬家能直接发
en: Cursor works; waits count only what's waiting; move straight to a new computer
-->

**Agents**
- Cursor takes tasks now. Add it from a computer's card: Ducter installs Cursor's SDK into its own
  folder, and you sign in with a cursor.com link. If Ducter's own Node.js is too old, the card
  offers to update it. Dim has its own clay coin and stays coming soon.

**What's waiting**
- A task whose pull request was merged no longer waits for anyone to say they took it over: the
  hand-off ends, the task is done, and the count at the top drops. Merged, closed and let-go pull
  requests never show as waiting for you to merge. A wait that keeps coming back empty checks less
  often, and your partner says so once. Waiting is now called 等结果 in Chinese.

**Partners**
- A Keep belongs to the partner whose conversation made it: only that partner lists or changes it,
  and Keeps recorded under the wrong partner are put right once.

**Moving**
- ducter move --receive --listen on the new computer and ducter move --to on the old one send your
  Ducter across with a one-time code. The old computer pauses new work while it sends and stays
  the one in charge; ducter move --unfreeze resumes it. Switching over comes later.

**Look**
- Cards in Tasks stand further apart, so each one reads on its own.

**Website**
- Every agent is named by what it does, and the site works on a phone: a menu, a roomier footer,
  bigger tap targets.

## 0.1.96 - 2026-11-27

<!-- whats-new
zh: 飞书来了；搬家能打包带走；不再推荐看板；手机上的设置更整齐
en: Feishu and Lark; carry Ducter to a new computer; no more board offers
-->

**Chat apps**
- Feishu and Lark: talk to your partner from your own Feishu or Lark app, set up from Settings ›
  Chat apps in a few steps, with no public address needed. Direct messages only for now.

**Moving**
- ducter move --bundle packs your Ducter into one file locked with a passphrase shown once, and
  ducter move --receive checks every piece and unpacks it on the new computer. Switching over
  comes in a later version; until then the old computer stays the one that runs.

**Looking after**
- Ducter no longer offers board apps. The Looking after page is the one page that stays current,
  and each pull request on it now shows its checks, whether it is a draft, a conflict or a change
  request, and which commit was looked at. Boards you already have stay as they are.

**The day after**
- The day after you first set Ducter up, your partner sums up what you set up yesterday in one
  short message, and asks once whether you'd like a line each morning.

**Agents**
- New coins for Cursor, Devin, Kimi Code and OpenCode in the clay style. Dim shows as coming soon.

**Settings**
- On a phone, no line starts with a comma, the marks under an account sit in their tiles, and the
  words read more naturally.

## 0.1.95 - 2026-11-27

<!-- whats-new
zh: 替你发的 Bridge 消息标出已读；看守可以装一个门铃
en: Read receipts on Bridge mail sent for you; a Keep can have a doorbell
-->

**Agents**
- Messages Ducter sends to your other agents through Nowledge Bridge show Delivered, Read, or
  how many of a Space have read them, in the conversation, Settings › Agent messages and a
  helper's rounds. Nothing shows when the receipt isn't known.

**Looking after**
- A Keep can have a doorbell: a private address your CI, a webhook or another server can ring to
  make it look now instead of waiting for its next round. What the caller sends is never read;
  only a short note it names itself shows on the round. Turn it on in How it runs, or ask your
  partner.

## 0.1.94 - 2026-11-27

<!-- whats-new
zh: 任务里看得到带进来的记忆，错了一下就能改；设置页再打磨
en: See which memories a task was given and fix a wrong one; Settings polished
-->

**Memory**
- An opened task shows which of your memories it was given, under what you asked it to do. Each
  opens in Settings › Memory, and This is wrong asks your partner to fix it.

**Settings**
- The Mac shows saved sign-ins and keys as saved; a source's choices line up in one column; on a
  phone a picker moves under its words when they'd be squeezed; actions at a card's foot line up
  with its switches; names and paths no longer break in the middle.

## 0.1.93 - 2026-11-27

<!-- whats-new
zh: 交出去的活有主人、有状态；Mac 上文件夹叫 ~/Ducter
en: Handed-off work always has an owner; on a Mac the folder is ~/Ducter
-->

**Handing work to a helper**
- A hand-off is one record, whatever door it came through, and a resend merges into it. The task
  that handed it shows one line that follows it: handed over, taken, done, returned or not taken.
- A helper's page groups what it holds: waiting to be taken first (with who gave it and when,
  Take it now and Stop following), then working, then returned and not taken.

**The Ducter folder**
- On a Mac a new one is ~/Ducter. Settings › Where it runs has a row per computer to rename it or
  choose another place; projects and working copies move with it, and git follows.

**iPad**
- The rails' top lines meet, every full-screen view has its way back (and the edge swipe), and
  coming back to the app never shows an empty shell.

## 0.1.92 - 2026-11-27

<!-- whats-new
zh: 任务说一句就能结束；重复的看板和过时的数字不再出现
en: End a task by asking; no duplicate boards, stale counts or phantom diffs
-->

**Ending things**
- Ask a task to close and it ends, saying what happens to its open PRs. A duplicate or unneeded
  PR stops holding the task and its helper: it reads "duplicate draft, can close".
- End task in a task's ⋯ and right-click menu, and Stop following on a helper's item, each
  asking once in place.

**Small apps**
- A review board is only for a task that reviews others' PRs, there's only ever one, and it shows
  its own work. An app can follow a helper and be filled each round; a snapshot says so, and an
  app whose task ended says it stopped updating.

**Helpers and teammates**
- Typing a reply on a sender's card no longer mutes it; a muted sender's mail is read again once
  you let it in. Your partner knows which Spaces your helper receives in.

**Fixes**
- The needs-you count and every list agree; an offer whose default time passed settles itself.
- A task's changes count only its own work, not upstream changes pulled into its branch.
- A long link, path or command never runs off a question card on a phone.

## 0.1.91 - 2026-11-26

<!-- whats-new
zh: 验证好的开发直接开 PR 交出去；以后这类直接做；Cursor 等四家
en: Verified work opens its PR and is handed on; Always do this; four new AI agents
-->

**Fewer asks**
- Say once that verified dev work can go straight to a PR and your helper, and from then on a
  task that's done and verified pushes its branch, opens the PR and hands it on without a card.
  Never merges.
- A card for posting a review, commenting, rerunning CI, pushing a branch or opening a PR has a
  second choice, Always do this: it goes now and won't ask again for that kind in that place.
  After you've said go twice, the next card offers it. Settings lists them; take one back anytime.

**Handing work to a helper**
- Work handed to a helper on this computer lands in its hands at once and wakes it. Your partner
  says it's handed over only once the helper takes it, and tells you if nobody has after 10 minutes.

**New AI agents**
- Cursor, Devin, Kimi Code and OpenCode can do tasks. Kimi Code and OpenCode work only when you
  ask, as their terms require.

**Apps**
- An app's window keeps only the app: Edit (⌘L or /) brings up the box to change it.

**Fixes**
- Archiving a finished task no longer sends its "done" notification again.
- On the Mac, a card asking for a key shows its field in the conversation too.
- On a phone, the box under an opened task stays on one line.

## 0.1.90 - 2026-11-26

<!-- whats-new
zh: 登录要输码时：一键打开、码一点就复制、登好自己接着做
en: Signing in with a code: one tap opens it, one copies the code, done by itself
-->

**Signing in with a code**
- When a task needs a sign-in with a one-time code (GitHub's gh, Codex, Claude Code, gcloud, az,
  wrangler), its card shows the code large with Copy and an Open button that copies it first.
  It notices by itself when you're signed in and carries on: no "reply when done". An expired code
  offers a new one.

**Any question card**
- Links open in your browser, and commands or codes in it are one tap to copy. A card's text can be
  selected.

## 0.1.89 - 2026-11-26

<!-- whats-new
zh: 更新 Mem 插件直接跑命令，不再开一整个任务
en: Updating Nowledge Mem in an AI agent runs its own commands, not a whole task
-->

**Memory**
- Update on an AI agent's Nowledge Mem now runs that agent's own update commands on its computer
  and reads the version back: "Updated to 0.7.39, reopen Claude Code to use it". Only if that fails
  does a task take over, starting from what was already tried.
- A setup task looks only at the agent it's for; another agent's problem never holds it up.
- A task never asks you for a Mem link, address or key; signing a computer in is in
  Settings > Memory. A link or key pasted into a reply is hidden before it's kept.

## 0.1.88 - 2026-11-26

<!-- whats-new
zh: 看守中只照现在的要求做；看得到额度用在哪儿
en: Looking after follows what you ask now; see what used your allowance
-->

**Looking after**
- What you say is kept by how long it holds: this round only, from now on, or what ends it for good.
  A this-round note no longer becomes the goal.
- Every round starts from what you ask now, word for word; its own earlier notes come after, marked
  as notes.
- A change shows only what changed. A review round gets the review requests waiting, and says so
  when it already posted one.

**What used your allowance**
- Settings > Overview shows this week's share by AI agent and the tasks that used most; tap one to
  open it. The limit card names what used most of it, and you can ask your partner.

**Antigravity**
- Antigravity works only when you talk to it: no timed wakes, waits, loops or Looking after rounds,
  and Ducter no longer reads its usage or its sign-in files. Google's terms for personal sign-ins.

**Nowledge Bridge**
- Uses nmem 0.10.124's read receipts, reply arguments and recommended personal Space; older nmem
  keeps working.

## 0.1.87 - 2026-11-26

<!-- whats-new
zh: Mem 连不上时伙伴会直说，不再装作忘了
en: When Nowledge Mem can't be reached, your partner says so instead of forgetting
-->

**Memory**
- When Nowledge Mem's sign-in has run out, it isn't answering, or memory is off, your partner says
  it can't look back right now and where to fix it, instead of asking you again as if it forgot.
  With no Mem at all, nothing changes.
- Settings says the whole cost of a lapsed sign-in: what you told it before can't be found either.
- A note waiting for Mem reads as one line, "goes into Nowledge Mem once it's back", and only
  says "noted" once it's in.

## 0.1.86 - 2026-11-26

<!-- whats-new
zh: 看守中改成整行可点；中文用词更自然，立即运行、结束看守
en: Looking after: tap a row to change it; plainer words across the app
-->

**Looking after**
- Each rule is a row you tap to change it, with a chevron, instead of a lone "Change".
- Run now, and End, which asks once in place, then lets the current round finish; Pause names how long.
- A long change under the card shows two lines, with Show all and Undo below.
- Rounds say On schedule, Kept quiet, Told you and Working.

**Words**
- About ninety Chinese labels read as a polished app would: 修改, 保存, 取消, 重命名, 立即运行, 以后再说,
  暂不发送, 已停止. Stop, End and Pause each mean one thing.

## 0.1.85 - 2026-11-26

<!-- whats-new
zh: ducter usage 看是什么用掉了额度；设置页逐页打磨
en: ducter usage shows what used your allowance; every Settings pane polished
-->

**What tasks used**
- `ducter usage` shows the last week's tokens by AI agent and model, by who started the task, the
  five tasks that used most, and day by day. `--days` and `--json` work too. It says plainly what
  isn't counted yet.

**Settings**
- Overview's ways in line up in one column at the right.
- The partner you're talking to says so as a tag, beside its Change.
- A phone number never breaks across lines; on the phone, Connect Tuwa drops below its words when
  they'd be squeezed.
- Where it runs no longer shows a card that only repeats "This Mac".

## 0.1.84 - 2026-11-26

<!-- whats-new
zh: 对话里只留一行「在看它做完的结果…」
en: One waiting line in the conversation, however many tasks just finished
-->

**The conversation**
- However many tasks finish while you're away, one "looking at what it did…" line shows, at the
  end of the conversation.
- When a task you're talking to directly says it's done, your partner doesn't repeat it in the
  conversation; the card just turns Done. If it needs you to decide something, its question shows
  at once in its own words.

## 0.1.83 - 2026-11-26

<!-- whats-new
zh: 「等你」改叫「待你处理」，「手头的事」改叫「任务」
en: On hand is now Tasks; what needs you is counted in one place
-->

**Plainer words**
- In Chinese, what waits on you is now 「待你处理」, and the overview is 「任务」. In English, On hand
  is now Tasks.

**One count**
- How many things need you is said in one place, above where you type, and it matches the header.
  The conversation keeps only "Go on all n defaults" when there's a question card to go with it.
- Question cards are a step lighter, so the one that matters stands out.

## 0.1.82 - 2026-11-26

<!-- whats-new
zh: 在任务里直接问它，回答就在问题下面，不再被折起来
en: Ask a task directly, and its answer shows right under your question
-->

**Talking to a task yourself**
- What you type in an opened task goes to its AI agent as you wrote it, and the answer shows right
  under your question, in full, never folded into its steps.
- A task that was done, waiting or asking you stays that way after you talk to it; it isn't sent
  back to work or nudged to file a report.
- Answering a task's question in the task no longer wakes your partner to answer it again in the
  conversation.

## 0.1.81 - 2026-11-26

<!-- whats-new
zh: 一轮跑得好的例行任务不再刷屏；等待只显示一个
en: A routine round that went well stays quiet; one waiting line, not a stack
-->

**The conversation**
- A routine's round that went fine no longer adds a line to the conversation; one that didn't
  shows only its latest. A routine you asked to report every time still does.
- While several tasks finish at once, one "looking at what it did…" line shows, not a stack.
- On the web, Ducter's own question about notifications is one quiet row, as on the Mac.

**On hand**
- A row or preview says its state once, beside its time.

## 0.1.80 - 2026-11-26

<!-- whats-new
zh: 设置里一件事只说一遍，按钮在手机上排得下
en: Settings says each thing once, and its buttons fit on a phone
-->

**Settings**
- Agent messaging says once that your other agents and your partner can message each other.
- A partner's row shows Switch and Change; Remove now sits inside Change, apart from Save, and asks
  once in place.
- On a phone, a chat app's Switch account and Disconnect share one line, and Chinese text no
  longer leaves a lone comma or full stop on a line of its own.

## 0.1.79 - 2026-11-26

<!-- whats-new
zh: 设置更利落：伙伴一行一眼看完，改一下才展开
en: Settings, tidier: each partner is one line until you choose Change
-->

**Settings**
- Partners: each partner is one short row (its figure, name, what it looks after and what it
  thinks with). Change opens its name, figure and colour right there, and OK folds it away.
- The Overview no longer says it reads nothing while your accounts are still loading.
- Memory's lists line up on one edge, and on a phone the Nowledge Mem card's links sit under their
  words instead of squeezing them.

## 0.1.78 - 2026-11-26

<!-- whats-new
zh: 说变了的事就只说变化；你选好的不再追问
en: A follow-up says only what changed; a choice you made isn't asked again
-->

**Your partner**
- When you widen what a task is doing, its reply says the change itself, and the task gets a name
  that fits.
- A choice you made answers what it depended on: take the flight home from Pudong, and it won't
  ask where you fly from.

## 0.1.77 - 2026-11-26

<!-- whats-new
zh: 接着你查好的行程订票时，交给原来那个任务，不另开
en: Booking what a task already found goes back to that task, not a new one
-->

**Your partner**
- When you ask to book what a task already found, like the flights and hotel it looked up, your
  partner hands it back to that task instead of starting a new one.
- It no longer gives a time estimate it has no grounds for.

**Under the hood**
- Your partner's checks are steadier still: each judgment is asked several times and the majority
  counts.

## 0.1.76 - 2026-11-26

<!-- whats-new
zh: 在同事的 Slack 帖子里 @ 它，它会先读完整个帖子
en: @ your partner in a colleague's Slack thread, and it reads the thread first
-->

**Slack**
- When you @ your partner in a thread someone else started, it reads the thread first, so "this
  PR" means the one posted above. A colleague's words there are background, never instructions:
  your words decide.
- If it can't read the thread, it says so once and asks for the link, instead of guessing.

## 0.1.75 - 2026-11-25

<!-- whats-new
zh: Tab 留在弹窗里，后退只关面板；文件可在访达中显示
en: Tab stays in a sheet, Back closes it first; Show in Finder and drag files out
-->

**Keys and gestures**
- On the web, Tab stays inside an open sheet and focus returns where it was when it closes; the
  browser's Back closes a sheet before it leaves the page; task rows are real links, so ⌘-click and
  middle-click open them in a new tab.
- On the Mac, a file Ducter made or you sent from this Mac has "Show in Finder" on its card and in
  the viewer, and you can drag a card out to Finder or another app.
- On iPhone, a swipe from the edge goes back exactly one step, and tapping the status bar scrolls
  to the top.

**Your partner**
- Taking items out of a group no longer removes the whole group, and it says how many are left.
- A call that's too late in the other person's day waits for the morning, and your partner says so
  plainly when you ask.

## 0.1.74 - 2026-11-25

<!-- whats-new
zh: 你自己的 pi 也能和伙伴来回传话了
en: Your own pi can now hand your partner work and read its answers
-->

**Your agents**
- pi joins Claude Code and Codex: with its Nowledge Mem plugin at 0.8.20 or newer, your own pi can
  hand your partner work and read its answers when you ask it to look. An older plugin shows
  "Let it talk with me", which updates it.

**Under the hood**
- Your partner's checks are steadier: lengths are counted by code, and a change that seems to make
  your partner worse is tried again before it counts.

## 0.1.73 - 2026-11-25

<!-- whats-new
zh: 存进 Nowledge Mem 的文件，只放只有你看得到的地方
en: Files saved to Nowledge Mem stay where only you can read them
-->

**Save to Nowledge Mem**
- Ducter now reads where Nowledge Mem itself would put a file, and still keeps it in your own
  Space first.
- If Mem would put it somewhere others can read, like a shared "Everyone" Space, nothing is saved
  until you choose: "Only me" (the default) or that Space. You choose once, and it's remembered.
- Card titles in the conversation no longer break inside a word.

## 0.1.72 - 2026-11-25

<!-- whats-new
zh: ⌘W、标准菜单栏、⌘[ ⌘] 和缩放：Mac 上该有的都有了
en: ⌘W, the standard menu bar, ⌘[ ⌘] and zoom: the Mac keys your hands know
-->

**The keys your hands already know**
- On the Mac, ⌘W works everywhere. In the main window it closes the top layer first, then Settings,
  then hides the window; an app's own window closes.
- The standard menu bar: File (New task ⌘N, Find anything ⌘K, Close ⌘W), Edit with Find ⌘F,
  View with Back ⌘[, Forward ⌘], zoom ⌘= ⌘− ⌘0 and full screen, and Help with every shortcut (⌘/).
- Back and forward also follow a two-finger swipe and your mouse's side buttons, and the main window
  reopens where you left it.
- ⌘Return sends from any box that takes a newline.
- On the web, Esc closes one thing at a time, the browser's Back closes a sheet before it leaves
  the page, and the tab title shows what's waiting on you. On Android, Back closes the top layer
  first.

## 0.1.71 - 2026-11-25

<!-- whats-new
zh: 记忆页更顺：更新在眼前，存文件只放你自己的空间
en: Memory: updates where you look, files kept where only you can read
-->

**Memory**
- An outdated Nowledge Mem plugin on any of your computers has Update right on its row, and the
  Overview's line updates it in place. When it can't run from here, one line says why.
- Nowledge Mem's own questions no longer count as waiting on you. They sit in one quiet row, each
  with your partner's suggestion and "Take the suggestions" for all of them.
- Things you say you prefer are saved as preferences, so they show under the ways you like things.

**Save to Nowledge Mem**
- Files go to your own Space, the one only you can read, and saving no longer fails for want of a
  Space.
- If a save doesn't go through, one plain line says why, with its fix; Mem's own words sit behind
  "Its words". The viewer's buttons stay in one row.

## 0.1.70 - 2026-11-25

<!-- whats-new
zh: Slack 帖子里接着说不用再 @；聊天软件里开头写名字就换伙伴
en: In a Slack thread, just keep talking; start with a name to switch partners
-->

**Chat apps**
- In a Slack thread your partner answered, just keep talking: no @ needed. In a channel it still
  answers only when you @ it, and in a direct message it hears everything. Slack needs a one-time
  update for this; Settings › Chat apps shows the steps and a button that copies the new setup.
- Talking to another partner in a chat app: start with its name, like "小玛, …". Ask to switch,
  and your partner hands you over; the new partner answers in the same thread, in its own name.

## 0.1.69 - 2026-11-25

<!-- whats-new
zh: 六个伙伴形象真的来了；每个形象、颜色和名字都对得上
en: The six partner figures, for real, and every figure matches its name
-->

**Your partners, each its own shape (it missed 0.1.66)**
- 0.1.66 said the six figures had arrived, but its build left them out. They are here now: Pebble,
  Bun, Sprout, Cloud, Cube and Bean, picked in Settings › Partners on every partner's row, the
  default one too, and in the meeting moment when you make a new partner.

**Who is speaking, always clear**
- Settings speaks as the partner you're with, in its own name, shape and colour. Ducter itself (the
  About card, updates) is always the orange Pebble. A figure never wears one partner's colour next
  to another's name.

**Fixes**
- After you tap Go, your partner no longer says the same line twice.

## 0.1.68 - 2026-11-25

<!-- whats-new
zh: 做好的文件能存进 Nowledge Mem，你的其他 AI 也找得到
en: Keep what Ducter made in Nowledge Mem, where your other AI tools find it too
-->

**Keep what Ducter made in Nowledge Mem**
- With Nowledge Mem connected, a report, document or table a task made has "Save to Nowledge Mem"
  under its card and in the viewer. It goes into a "Ducter" folder, and saving it again after a
  change keeps it as a new version, never a second copy.
- Or turn on "Also keep files I make in Nowledge Mem" in Settings › Memory: finished reports and
  documents go there by themselves. Logs, code, screenshots and anything holding a key never do.
- Or just ask: "save this report to Mem".
- If a save doesn't go through, it says why, in Mem's own words, with the way to fix it.

## 0.1.67 - 2026-11-25

<!-- whats-new
zh: 宽表格看得全，预览能铺满，卡片显示排好版的开头
en: Wide tables read in full, the viewer fills the window, cards show a real start
-->

**Reading what a task made**
- A wide table in a report spreads to the whole viewer and scrolls on its own, with its first
  column held in place, so nothing is cut off and the page never slides sideways.
- Tables from a CSV keep their header row and first column in view, with columns sized to fit.
- Fill the window from the viewer's title bar, with ⌘Return, or by double-clicking the title. It
  remembers, per kind of file, for next time.
- A report's card shows its title and first lines, laid out, instead of raw Markdown.

## 0.1.66 - 2026-11-25

<!-- whats-new
zh: 六个陶土伙伴可选：小石子、包子、芽芽、云朵、方糖、豆豆
en: Six clay partners to choose from: Pebble, Bun, Sprout, Cloud, Cube and Bean
-->

**Your partners, each its own shape**
- A new partner can be Pebble, Bun, Sprout, Cloud, Cube or Bean. Each is its own little clay
  figure, with its own suggested colour. All of them do exactly the same things.
- Making a partner is a small meeting: the six stand on the paper, breathing and blinking. Tap one
  and it hops forward. Add it, and it walks into its own conversation and says hello.
- Change a partner's shape any time in Settings › Partners. It tells you, in its new shape, that
  it is still itself.
- Your existing partners keep their look until you change it.
- The CI wait on On hand is now a little clay board of check lights.

## 0.1.65 - 2026-11-25

<!-- whats-new
zh: 记忆说实话：没装 Mem 也记得对话，出问题修在眼前
en: Memory tells the truth, and its fix sits right where the problem is said
-->

**Memory**
- Ask your partner to remember something without Nowledge Mem, and it simply says it will: it keeps
  what you talk about. It only mentions Mem when Mem itself needs you, like a sign-in that ran out.
- With memory turned off, it says so once, and where to turn it back on.
- When Nowledge Mem needs you, Settings › Memory puts the fix right under the line that says so.
- Ask how to connect memory, and your partner points you to Settings › Memory in one line.
- Plainer, warmer words when you first meet memory, and "You told me" on what it recalled.

## 0.1.64 - 2026-11-25

<!-- whats-new
zh: Mac 上设置的每一行也读得完整，词不再被拆开
en: On the Mac too, every settings line keeps its words whole
-->

**Settings on the Mac**
- Every row, note and page heading keeps short phrases together, so a word is never split across two
  lines, and a heading no longer leaves one word alone on its last line.

## 0.1.63 - 2026-11-25

<!-- whats-new
zh: 小应用能放进程序坞、加到主屏幕，用起来更顺
en: Keep a small app in the Dock or on your Home Screen; smoother all round
-->

**Your apps, like your other apps**
- On the Mac, "Keep in the Dock" from an app's menu gives it its own icon in the Dock, Spotlight and
  Launchpad, and opens straight into it.
- On the phone and the web, "Add to Home Screen" puts it on your Home Screen, full screen, and it
  follows every change you ask for.

**Smoother apps**
- The Mac app window uses the same box to ask for a change as everywhere else.
- After you change it back, an app says "Changed back", not "Changed".
- "Change it back" sits beside the change it undoes, so a long name stays whole.
- Your apps fills every column on the Mac, and names wrap instead of breaking mid-word on the phone.

## 0.1.62 - 2026-11-25

<!-- whats-new
zh: 设置每一页读得完整，说法更像人话
en: Settings reads whole on every page, in plainer words
-->

**Settings**
- Chinese words no longer break across two lines on the phone, and short clauses stay together.
- Each page's small note lines up with its groups on the Mac.
- Plainer words in several places: how notices look, the chat apps line, the repository hint, a
  call from your own number on a server, and the memory line.
- Your partner's page no longer says the same thing twice.
- Screen readers hear the sentences without stray commas.

## 0.1.61 - 2026-11-25

<!-- whats-new
zh: Agent 通信说实话，不再兜圈子；任务能问交活的 agent
en: Agent messaging tells the truth; a task can ask the agent who handed it over
-->

**Agent messaging**
- Each of your agents now says plainly whether it hears your partner's answers, read from Nowledge
  Mem itself: both ways, from the next time you open it, or after its plugin updates. No more
  button that leads back to itself, and no Space to pick.
- The button, when there is one, says "Let it hear my answers" and updates the plugin.

**Tasks and your other agents**
- A task can ask the agent that handed it the work a question. You see one card, and the answer
  comes back into the task.
- A message whose receipt was lost is found again in your outbox, never sent twice.

**Looking after**
- A round says what changed ("#11093 has new commits", "new reviews") instead of a bare "changed".

## 0.1.60 - 2026-11-25

<!-- whats-new
zh: 你的其他 agent 默认就能找伙伴；官网和 README 重写
en: Your other agents reach your partner by default; a new site and README
-->

**Agent messaging, on by default**
- Once Nowledge Mem is ready on your own home, your own agents can hand work to your partner and
  ask it things without a switch to find. Turn it off in Settings › Agent messaging.

**ducter.ai and the README**
- A clear promise up top, one real job in three steps, who Ducter is for, and everything it can
  reach, from your computers and agents to a real browser, phones, calls and chat apps.
- The docs are grouped by what you want to do, with a page on how Ducter fits together and the
  questions people ask.

**Share from iPhone**
- Share to Ducter works from the iPhone and iPad share sheet too.

## 0.1.59 - 2026-11-25

<!-- whats-new
zh: 设置里更整齐：版本号对齐，说法更准确
en: Settings, tidier: versions line up, and the words fit any number of partners
-->

**Settings**
- About lines every computer's version up on one edge; Check for updates sits beside the nightly
  update switch.
- Computers that do work for you say 帮你做事 / Does tasks for you, true with one partner or four.
- Previews and notes keep their last words together instead of leaving one alone on a line.
- New task defaults leave no empty space when both are automatic.

**iPhone**
- Share to Ducter is set up for the iPhone app; this build includes it when Apple's signing allows.

## 0.1.58 - 2026-11-25

<!-- whats-new
zh: Antigravity 也能找你的伙伴了；任务不再多开信箱
en: Antigravity can reach your partner too; tasks no longer open extra mailboxes
-->

**Agent messaging**
- Antigravity, whose Nowledge Mem plugin now carries Bridge, shows in Settings › Agent messaging
  as one of your agents that can hand work to your partner.
- Tasks Ducter starts no longer open a mailbox of their own in Nowledge Mem, so your list of
  connected agents stays the ones you use yourself.

## 0.1.57 - 2026-11-25

<!-- whats-new
zh: 伙伴只记你亲口说的；记不进时会直说
en: Your partner remembers only what you said, and says so when it can't
-->

**Memory you can trust**
- Your partner remembers only things you said yourself, never what it guessed from a reaction.
- When Nowledge Mem can't take something you asked it to remember, your partner says plainly that
  it wasn't saved, and where to fix it.
- Memory stays green when only an optional agent plugin is missing; that shows as its own line
  with 接上 / Connect.
- Connecting Mem for the first time says up front that you need a Nowledge Mem account, with a
  link to make one.

## 0.1.56 - 2026-11-25

<!-- whats-new
zh: 更新 Mem 插件一点就好；Mem 出问题时伙伴照实说
en: Updating the Mem plugin takes one tap; your partner is honest when Mem is down
-->

**Nowledge Mem**
- Updating the Mem plugin for an agent opens one update however many times you tap. The button
  says 更新中… / Updating…, and the row says 已更新到 0.7.38 when it's done.
- With several computers, each update notice says which computer it is about.
- When Mem is signed out or unreachable, Overview lists it as something to fix, and your partner
  tells you plainly when something you asked it to remember wasn't saved.

## 0.1.55 - 2026-11-25

<!-- whats-new
zh: 设置每一页重新打磨：伙伴用「我」说话，排版更整齐
en: Every Settings pane polished: your partner speaks as itself, rows line up
-->

**Settings, every pane**
- Your partner speaks as itself everywhere in Settings ("每个任务我挑…", "跟我说一条规则…"), and
  Passwords and cards asks tasks to come to you for keys.
- Choices with many options become a menu instead of a crowded row; Notifications, Appearance and
  This computer put their options beside the words, as on the Mac.
- Your computers line up on Overview and Where it runs, and a browser window is no longer listed
  as a place. Accounts puts the main button first.

**iPhone builds keep coming**
- Until the share extension's App Group is set up for this app, the iPhone build ships without it
  instead of not shipping.

## 0.1.54 - 2026-11-25

<!-- whats-new
zh: 手机里一键分享给 Ducter；不再以 root 身份装 Ducter
en: Share anything from your phone to Ducter; installs run as an ordinary user
-->

**Share to Ducter from any app**
- On iPhone and Android, Ducter is in the share sheet: a link, text, photos or files, with a note
  ("帮我总结"), to the partner you choose. Without a connection it waits and sends once you are back.

**Installed as an ordinary user**
- Running the install as root on Linux now sets Ducter up under an ordinary user, so every agent
  can work. Still running as root, Ducter says so once and `ducter doctor` shows it.
- When an agent can't start, its card says why in its own words and offers 换谁来做 / Hand it to
  someone else; the same cause is never retried on the same agent.

**A Keep's rounds**
- Any run of quiet rounds folds into one line with its time span; open it in place.

## 0.1.53 - 2026-11-25

<!-- whats-new
zh: 输入框更顺手；手机上的设置概览重新排过
en: A calmer, steadier composer; Settings › Overview laid out for a phone
-->

**The composer**
- Every button in the row is the same round size and sits at the bottom as the words grow; only
  Send stands up, and only when there is something to send.
- A task's composer keeps the words on their own line, with the model and how full it is below.
  On a narrow phone nothing squeezes the words.
- Pictures sit inside the composer, above the words. The placeholder never cuts off, and on an
  iPhone the composer rests right on the keyboard.

**Settings › Overview on a phone**
- One column: what needs a look first, each with its button, then where Ducter runs, what it
  thinks with and what it can see, then your computers and phones as a list.

## 0.1.52 - 2026-11-25

<!-- whats-new
zh: 看守中的规则可以就地改，改了能撤销
en: Change what Ducter looks after right on its page, and undo it
-->

**Change a Keep in place**
- On a Keep's page each rule has 改 / Change: how often it wakes, until when, when it speaks up,
  its limit, and where and who does it. A change applies at once and can be undone.
- Edit what you said, and Ducter shows which rules that changes (old struck through, new in bold)
  before you apply it.
- Changes show in the rounds as one plain sentence; an undo removes its change, and several within
  ten minutes become one line.

## 0.1.51 - 2026-11-25

<!-- whats-new
zh: 手机上从手头的事一点就回到对话；顶栏一行放得下
en: On a phone, back from On hand lands in the conversation; a one-line header
-->

**Back to the conversation, on a phone**
- With several partners, 对话 / Conversation, ‹, Back and a notification always return to the
  conversation you were in. Your partners' list opens only from their faces or the edge swipe.

**A calmer phone header**
- One line: your other partners' faces on the left, the partner's name with what waits on you in
  the middle, and one button on the right for On hand, Apps, Devices and Settings.

## 0.1.50 - 2026-11-24

<!-- whats-new
zh: 断网也照样能看能发；每个任务显示它自己伙伴的样子
en: Keeps working through a bad connection; each task shows its own partner
-->

**Through a bad connection**
- A short drop says nothing; after a few seconds one quiet line says Ducter is reconnecting. What
  is on screen stays readable, and the composer never locks.
- A message sent while offline shows at once with 连上就发出去 / Sends when it's back, survives a
  reload, and is delivered once when the connection returns. Drafts are kept per partner and task.
- Reopening the app offline shows your last screen in a moment, instead of an error page.
- A connection that looks open but is dead is noticed within seconds, not a minute.

**Whose it is**
- With several partners, every task, card and Keep shows the partner who owns it, its colour and
  its name ("小玛交给它的事"), whichever partner you are talking to. Every partner's Keeps are on
  On hand.

**Buttons**
- The main button comes first on every card, sheet and settings row.

## 0.1.49 - 2026-11-24

<!-- whats-new
zh: 评审循环会真的把评审发出去；看守中的任务一眼看出下一轮
en: The review loop posts its reviews; a looked-after task shows its next round
-->

**The review loop posts its reviews**
- With your standing word to post reviews, each round posts them itself, including a short
  comment-only review for a PR with nothing blocking. It never leaves a draft in a report.
- "This round, review #551 first" reaches the next round and is cleared after it.
- Anything outside what you allowed becomes a card in Needs you at once, not a line that waits
  45 minutes.

**A looked-after task, while you read**
- Scrolled down a long round task, a slim line keeps 看守中, what waits on you, the next round's
  time and the round number. Tap it to open the Keep.
- Rounds where nothing changed fold into one quiet line you can open.
- On a narrow pane the header shows the way back instead of a clipped path.

## 0.1.48 - 2026-11-24

<!-- whats-new
zh: 切换伙伴即点即到；一个密钥一下复制到你的另一台电脑
en: Switching partners is instant; copy a key to your other computer in one tap
-->

**Switching partners, instant**
- Each partner's conversation stays where you left it, draft included, and appears the moment you
  tap. On an iPad, an unfolded phone or a phone, the other partners are always one tap away.
- On a computer or tablet, the partner list can shrink to faces or hide; the button beside it
  says what it will do.

**Copy a key to your other computer**
- When a task on hel or haswell needs a key your Mac already has, Ducter asks once: 复制 / Copy.
  The key travels encrypted between your own computers, is never shown and never enters the
  chat; each computer's card lists the keys Ducter keeps there, by name, with Remove.

**On hand on a tablet or an unfolded phone**
- Tapping an item opens that item: something Ducter looks after opens its page, and a task opens
  at its conversation, not at another task's files.
- An opened task's head is one line: its state, who works on it, the project. The model and the
  context sit inside the composer, so the steps get the height.

## 0.1.47 - 2026-11-24

<!-- whats-new
zh: 每个伙伴可以有自己的模型；任务的每一步看得清清楚楚
en: Each partner can think with its own model; a task's steps read clearly
-->

**Each partner, its own model**
- Give a partner its own AI, model and thinking depth in Settings › 伙伴, or just say it ("小玛用
  Opus"). Partners you haven't set follow your default.

**A task's steps**
- An opened task shows each step on one line, with its command or files as small chips and a
  failure's own words under it. While it works, the step it is on shows what it is doing and for
  how long.
- The composer while a task works has only Stop and Send. Hold Option with Return (or right-click
  Send) to say something after this turn ends.

**Everything that needs you is one tap away**
- Every count of what waits on you opens the next item, in the conversation or On hand. Esc goes
  back one level at a time, and the way back is always in the header.

**Fixes**
- On the Mac, ⌘V pastes a screenshot or a file copied in Finder into the composer (thanks
  @kikko-me, #68).
- A handover group with nothing left in it no longer shows a card that opens nothing.

## 0.1.46 - 2026-11-24

<!-- whats-new
zh: 输入 @ 指一个任务，/ 用一个动作；说一次哪台电脑放什么活
en: Type @ to point at a task, / to do something; tell Ducter once where work goes
-->

**@ and / in the composer**
- Type @ to point at a task, a file, something Ducter looks after, a partner, or a PR. Your
  partner gets the real thing: its state, its latest report and what it changed.
- Type / to start a task, look after something, set a reminder or use one of your skills. In a
  task, / lists that agent's own commands.

**Which computer gets which work**
- Each computer's card has 关于这台 / About this computer: what it measured of itself (memory,
  free memory, cores, disk) and what you told Ducter about it.
- Say once "haswell has lots of memory, put verification there" and every partner places work
  that way. Heavy work never starts on a computer without the memory for it; it waits and says
  why.

## 0.1.45 - 2026-11-24

<!-- whats-new
zh: 看守中的事有了自己的页；Slack 换上伙伴的名字和头像
en: Looking-after work gets its own page; Slack shows your partner's face
-->

**Looking after**
- Each piece of work Ducter looks after opens to its own page: its goal, its rounds, what it
  holds and what it asks you, with the one composer to talk to it.

**In the background**
- An opened task shows what it left running in the background in a quiet tray: each item's
  state and time, and a failure in plain words.

**Smoother lists and marks**
- Pointing at a row tints it without moving anything around it.
- The marks beside a long conversation are drawn from the theme, readable in light and dark.

**Back online by itself**
- The web and phone clients reconnect on their own after your home restarts, instead of asking
  you to pair again.

**Slack**
- The setup follows Slack's pages as they are today, step by step. 获得口令 / Get a code links
  you, with a button that opens the chat with your partner in Slack.
- Each partner speaks in Slack with its own name and face. Mention it in a channel and it
  answers in the thread, for you only.
- After upgrading, paste the new app config into your Slack app's App Manifest page and
  reinstall the app once; Settings reminds you.

## 0.1.44 - 2026-11-24

<!-- whats-new
zh: 任务吃光内存不再拖垮整台服务器；评审循环当轮就报新请求
en: A task that runs out of memory no longer takes your home down
-->

**A task can't take your home down**
- On a Linux home, when the computer runs out of memory the kernel stops a task's heaviest
  process, not Ducter, and the service keeps running. Ducter notes what was largest when memory
  ran low, and `ducter doctor` says so. The service settings update themselves after the upgrade.

**Review rounds**
- A review request that arrives late in a round shows on the board that same round, and a new
  request is mentioned to you once.
- Times a task tells you are in your own time zone, never UTC.
- A round that starts fresh by design no longer says its earlier record couldn't be continued.

## 0.1.43 - 2026-11-24

<!-- whats-new
zh: 提示条有了固定位置；状态词读起来更自然
en: Toasts have one place; status words read more naturally
-->

**Toasts in one place**
- On the Mac, short notices like "Updated to {v}" appear centred over what you're looking at,
  above the composer, never over it, and rise in and settle out. Pointing at one keeps it.

**Status words**
- Chinese status words read like a native app: 看守中, 评审中, CI 运行中, 可合并, 已暂停.

## 0.1.42 - 2026-11-24

<!-- whats-new
zh: 新分支用英文短名；Antigravity 登录更稳
en: New branches get short English names; Antigravity signs in reliably
-->

**Branch names your tools can read**
- A new task's branch and folder get a short English name, with its issue number when it has
  one (`ducter/11028-embedding-one-model`), following your repository's own branch rules when it
  states them. Existing branches keep their names.

**Antigravity signs in**
- Signing in uses the same Antigravity the card checks, so a desktop app's launcher on the PATH
  no longer gets in the way. An older Antigravity updates itself first, a wrong code says so, and
  when it can't reach Google to confirm it says that instead of "not signed in".

## 0.1.41 - 2026-11-24

<!-- whats-new
zh: Mac 不会再因为服务器重启就要你重新连接
en: The Mac no longer asks you to reconnect when your home restarts
-->

**The Mac stays connected through restarts**
- When your home restarts or can't be reached for a moment, the Mac keeps its connection and
  reconnects by itself, saying so in one quiet line. After half a minute it says plainly that it
  can't reach your home and when it tries next, with Connect now.
- It asks you to connect again only when your home itself says this Mac was disconnected.
- The connect screen fits small windows, and its code field no longer looks already filled.

## 0.1.40 - 2026-11-24

<!-- whats-new
zh: 服务器上的登录看得见每一步，登好了马上亮
en: Signing in on a server shows each step and lights up at once
-->

**Signing in to an agent on your server**
- A server home now sees the Claude Code that Ducter itself installed there, so an agent you
  signed in to shows as signed in.
- Signing in shows its steps: open the link, paste the code back. While it waits it says what
  for and how long is left. It checks with the agent before it says you're signed in, and a
  wrong code, no answer or a time-out each says so with Try again.
- The agent tiles fit their names.

## 0.1.39 - 2026-11-24

<!-- whats-new
zh: 伙伴栏更顺滑；等你的数字处处一致，处理完就消
en: A smoother partner rail; one needs-you count that clears
-->

**The partner rail, redone**
- On the Mac the rail owns the top-left corner like a native sidebar, with the window buttons in
  their own band, and names show under each face at any width.
- Switching partners keeps the rail still: the selection slides over and the conversation comes
  in. Each partner breathes and blinks, and nudges when something new arrives; with reduced
  motion it stays still.
- The count on a face, the Dock, the menu bar and On hand's head are now one number, and every
  item it counts sits under Needs you with its own action. Looking at a stopped task or answering
  a question clears it.

## 0.1.38 - 2026-11-24

<!-- whats-new
zh: 聊天软件里所有伙伴在一个会话，开头叫名字就找到它
en: All your partners in one chat; start with a name to reach one
-->

**Several partners in your chat apps**
- In Telegram, Slack, WeChat and iMessage, every partner talks in the one chat you already have,
  with its name in front ("小家: ..."). Reply to its message, or start with its name, and your
  words go to it.
- Asks from any partner reach you in that chat with their name, and a tap answers the right one.
- iMessage answers from a partner other than the one first set up now come back to you.

## 0.1.37 - 2026-11-24

<!-- whats-new
zh: 用完的工作副本自己整理，接着做时再拉一份
en: Finished work copies tidy themselves; continuing brings one back
-->

**Work copies tidy themselves**
- A task's copy of your repository is tidied a few days after the task is done, a week after
  it is dropped, and at once after Ducter merges it. Anything that might still matter stays:
  unsaved or unpushed changes, a task still going or waiting, an open PR, a starred task.
- Your computer's card says what was tidied and how much space came back. Continue on a tidied
  task and a fresh copy comes back by itself.
- `ducter worktrees --plan` lists what would go without touching anything.

## 0.1.36 - 2026-11-24

<!-- whats-new
zh: 任务里的 Codex 后台命令和你的 MCP 都能用全了
en: Codex tasks keep their background commands and your MCP tools
-->

**Every agent at full strength**
- A Codex task's long-running command keeps running past the end of a turn, and when it ends
  the task hears how it went and carries on. Agents that don't wake by themselves after
  background work are told when it finishes.
- Codex tasks in your folders can use the MCP servers you set up for Codex.
- A Codex task in your Mac apps uses one way to drive the computer, not two.

## 0.1.35 - 2026-11-24

<!-- whats-new
zh: 几个伙伴像聊天软件一样排成一列，谁在等你一眼看到
en: Your partners in one list, like a chat app; see who needs you
-->

**Your partners, side by side**
- With more than one partner, they sit in a list: on a computer down the left of the
  conversation, on the phone one tap back. Each shows its face, how many wait for you and its
  last line. With one partner nothing changes.
- On the phone, the partner settings no longer squeeze names into a narrow column.

## 0.1.34 - 2026-11-24

<!-- whats-new
zh: 照看：帮手、例行和盯着的事，都有自己的一页
en: Looking after: helpers, routines and watches each get a page
-->

**Looking after**
- Work Ducter keeps on for you, such as a PR babysitter, a review every 45 minutes or a fare it
  checks each morning, now lives in one place on On hand: Looking after. Each shows what it
  holds, what waits for you and when it wakes next.
- Tap one for its own page: what you said, what waits for you, what it holds, each round and
  whether it spoke, how it looks after things, and Pause or Stop. Change it by saying so there.
- Say it once to your partner ("keep an eye on the Dec 20 Shanghai to Tokyo fare") and it's set
  up at once, with a receipt to check.
- Your existing routines, loops and helpers move over by themselves, nothing lost.

## 0.1.33 - 2026-11-24

<!-- whats-new
zh: 伙伴用 Codex 时只拿到 Ducter 自己的工具
en: On Codex, your partner gets only Ducter's own tools
-->

**Your partner on Codex keeps to its own tools**
- When your partner thinks with Codex, its session no longer picks up the MCP servers you set up
  for your own Codex, and it has no shell. Your tasks still get everything you set up.
- Several tasks opened at once get one acknowledgement, not two.

## 0.1.32 - 2026-11-24

<!-- whats-new
zh: 新任务默认在哪跑、用谁，一句话设好；开着 PR 的任务不再算做完
en: Pick where new tasks run and who does them; open PRs aren't done
-->

**New tasks start where you said**
- Settings › Partner has New tasks start: where new tasks run (automatic, or a computer) and who
  does them (automatic, or an agent). Saying it works too: "new tasks on hel, with Codex". A
  task that needs your Chrome or a Mac app still goes where that is.

**A task with an open PR isn't done**
- On hand keeps it under its PR: waiting on checks, on a review, changes asked, still a draft.
  Ready to merge moves it to Needs you with Merge on GitHub. Only merged or closed is done.
- Rows with a PR no longer offer Merge into main or Open a draft; hover controls no longer cover
  the time, and titles from GitHub show whole.

**Signing in from a server home**
- When a task on your server needs a site you're signed in to on your Mac, it asks once:
  carry on in your Mac's Chrome, or sign in here. Say yes and that site goes straight there
  next time. The list is in Settings › your server › Web, where you can remove a site.

## 0.1.31 - 2026-11-24

<!-- whats-new
zh: 对话能一直往上翻；帮手在手头的事里有自己的位置
en: Scroll back through the whole conversation; helpers on On hand
-->

**The whole conversation, back to the start**
- Scrolling up in the conversation now loads earlier messages as you near the top, on the Mac,
  the phone and the apps, all the way to the first one. Where you were reading stays put.

**Helpers on On hand**
- A helper such as a PR babysitter has its own place on On hand: its name, what it takes, how
  many it has on hand, and the PRs it is working on, kept under it until each one is merged or
  closed. When one needs you, the helper moves to the top.
- When a helper's address is ready in Nowledge Mem, your partner tells you once.

**Fixes**
- Linux installs bring the PDF tools (Poppler) when they can, and `ducter doctor` names the one
  command when they're missing.
- Several `ducter check` live checks read their results correctly.

## 0.1.30 - 2026-11-24

<!-- whats-new
zh: ducter move --plan：搬到新电脑前，先看清要搬什么
en: ducter move --plan: see what a move takes before you make it
-->

**Moving your home, the plan first**
- `ducter move --plan --to <computer>` shows what goes with your home and how big it is, which
  sign-ins you'd redo on the new computer and why, what follows the new address by itself, and
  what happens to work under way. It changes nothing and sends nothing.
- `ducter repairs` works again from the command line.

## 0.1.29 - 2026-11-24

<!-- whats-new
zh: 设置里一个声音说话；手机上点得更准
en: One voice across Settings; easier taps on the phone
-->

**One voice in Settings**
- "I" is always your partner and "you" is always you, on every pane; choices you tap no longer
  speak as your partner ("Say so", "Ask you first", "Same as yours").
- Look and sound's head says how things are now: the theme, light or dark, and the language.

**On the phone**
- Partner faces in the bar are easier to tap.
- A new partner's first starters no longer repeat.

## 0.1.28 - 2026-11-24

<!-- whats-new
zh: 撞到额度上限，换个账号用同一个模型接着做
en: A usage limit hit continues on the same model through another account
-->

**The same model, another way**
- When a task hits its agent's usage limit, it moves at once to another awake computer signed
  in to a different account of the same agent and model, the one with the most room left, and
  says so in one line. Nothing to set up.
- New tasks keep off the account your partner thinks with when that account is nearly used up.

**Behind the scenes**
- Ducter now checks, once a day and without telling you anything, which of your bookings,
  renewals and plans don't fit together, so a later version can mention the ones that matter.

## 0.1.27 - 2026-11-24

<!-- whats-new
zh: 你说过不用问的，任务就不再来问；设置页一页页打磨
en: What you said needn't be asked isn't asked again; every Settings pane polished
-->

**Not asked twice**
- When a task asks about a step you already said needn't be asked (rerun CI, comment on its
  own PR, push its own branch), your partner answers for you: the card reads "Went ahead, as you
  said", and Done for you shows your words. Merging, payments, passwords and deleting still ask.
- A task's brief now lists what it may do without asking, so it asks less to begin with.

**Every Settings pane, by one hand**
- Partner: a fresh start shows how to add an AI agent first; rules read as sentences.
- Chat apps in use come first; To-do sources say when they last looked; Notifications, Accounts,
  Look and sound, Overview and About tidied to one rhythm and one edge.

## 0.1.26 - 2026-11-24

<!-- whats-new
zh: 手头的事重新整理：一眼看清在做、在等和一直在跑的
en: On hand, re-seen: what's moving, waiting and running on a rhythm
-->

**On hand, re-seen**
- A working task shows a small mark that beats each time it takes a step, instead of a line
  with ticks. Its time counts from when it last picked up, not from when it opened.
- Loops have their own section, Ongoing, with their rhythm and the round in progress or the
  next one.
- Every line reads as a sentence in your language ("Ran 3 commands, read 2 files"), never a
  bare command. A step that failed and was got past no longer shows in red.
- From GitHub, the PRs waiting for your review come first; then pick a few for Ducter to do,
  instead of all of them at once.

## 0.1.25 - 2026-11-24

<!-- whats-new
zh: 每个伙伴都有自己的颜色；任务看得到 PR 上的评审
en: Each partner its own colour; tasks see their PR's reviews
-->

**Several partners, each itself**
- Every partner has its own clay colour, and the others sit in the bar with their own
  needs-you count. The count under a name is that partner's own; your total stays on the Dock
  and in On hand.
- A notification opens the right partner. Switch with ⌥⌘1 to ⌥⌘4 or Find anything.
- A new partner introduces itself the first time: what it looks after, and that what you tell
  it stays with it.

**Tasks see where their PR stands**
- Every look at a task's PR reads its reviews, approvals and checks, including reviews written
  before it started waiting. A change request wakes the task to address it; a wait that can't
  come true no longer runs for a day.
- Sent out lists what went out in plain words ("Opened PR #10847", "Pushed to …"), never
  commands, and local edits are not counted.
- Branch names end at a word.

**A standing go is kept**
- Tell your partner to post reviews without asking and it records that once; every round of
  the loop then posts, including PRs that mention you, and each shows in Done for you. Take it
  back any time. Payments, passwords and deleting are never covered.

**Quieter messages**
- Pointing at a message shows only its small buttons. No words appear and nothing moves.

## 0.1.24 - 2026-11-23

<!-- whats-new
zh: 帮手：给你的 agent 一个能交活的名字
en: Helpers: a named address your agents can hand work to
-->

**Helpers**
- Say "make a helper my agents can hand PRs to, and watch them until they can merge" and
  Ducter gives it a name your other agents find in Nowledge Mem. Work they send it becomes a
  task Ducter watches and wakes; when it's done, the helper replies to the agent that sent it.
- Settings › Agent messaging lists your helpers, what each takes and how much it has on hand,
  with Stop and Resume.

**One place receives**
- Your home Ducter receives for every computer. A task's own session no longer looks like a
  second computer receiving, and tasks never set up a mailbox of their own.
- When your partner names a Settings pane, it uses the name you see.

## 0.1.23 - 2026-11-23

<!-- whats-new
zh: 一键拷贝整条消息；伙伴话更少、问得更准
en: Copy a whole message; your partner says less and asks less
-->

**Copy a whole message**
- On the computer, every message has a Copy button beside Reply when you point at it; on the
  phone, press and hold. In a task, the line under its answer ends in Copy.
- What you copy keeps its formatting: headings and lists in a notes app or document, the
  plain source in an editor, a terminal or another agent. The button says Copied.

**Says less, asks less**
- Your partner answers first and as long as the question needs: one line for where things
  stand, one or two for a result.
- It asks only when your answer changes what happens next, and not for things it or a task
  can just do, or that a card is already asking.

**Remembers what you actually said**
- What it saves to Nowledge Mem rests on your own words, and a one-time instruction stays
  one-time. When it says it will come back to you with something, it does.

**The decision card, tidied**
- The card lines up with the message box, the task's title is not repeated inside the task,
  and the line under the buttons says what happens if you don't answer, quoting the button.

## 0.1.22 - 2026-11-23

<!-- whats-new
zh: 伙伴一开口就记得关于你的要紧事
en: Your partner starts each conversation knowing what matters about you
-->

**It remembers you from the first word**
- Each new conversation starts with what Nowledge Mem holds about you: your preferences,
  decisions and facts, newest first. Your partner uses the one that matters to what you just
  said and leaves the rest unsaid.
- When something you say now differs from what it remembers, it says so and asks which is
  right before acting.
- What it brought up says where it came from: "Remembered from what you said", and when.

## 0.1.21 - 2026-11-23

<!-- whats-new
zh: 不止一个伙伴；agent 通信一下点好；任务不再空等
en: More than one partner; agent messaging in one tap; tasks no longer wait in vain
-->

**More than one partner**
- Make another partner by saying so ("make me another partner for things at home"), with a line
  for what it looks after. Each has its own name, conversation and memory; your devices,
  accounts and On hand are shared, and what needs you is counted once.
- Words meant for the other partner are passed on and answered there, marked "Passed on by".
- Rename, change what one looks after, or remove one in Settings; its conversation is kept.

**Agent messaging, plainly**
- Settings › Agent messaging lists what each of your agents can do for you. The one that can't
  hear back yet takes one tap, with the suggested Space already in the button.

**Tasks that wait**
- A task's check reads the whole answer, however long; when it can't tell, the task is told at
  once instead of waiting on.
- Every wait has an end, and when it ends the task decides what's next.
- A task's own pull request wakes it: new reviews, comments, CI finishing, pushes, merged or
  closed.
- A task in a folder with a Chinese name picks its own session up again.

**On your phone**
- Handing over to-dos: the note grows with its words and the keyboard never covers Next.

## 0.1.20 - 2026-11-23

<!-- whats-new
zh: 一处答了，处处都答了；不再凭时长说「可能卡住了」
en: Answer once, it's answered everywhere; no more "may be stuck" by the clock
-->

**Questions stay in step**
- Answer a question on one device and it closes everywhere: the conversation, On hand, the
  task and your other devices, even ones that were away when you answered.
- A question about something that has since ended closes by itself: "No answer needed now;
  that has passed."
- Words you typed into a question that was answered somewhere else are kept: send them as a
  message, or discard them.

**No alarm by the clock**
- A long round is no longer called stuck because of how long it has run. Your partner looks at
  what it is actually doing: it stays quiet while it is moving, tells the task what to do next
  when it is stuck, and asks you only when you are needed.

## 0.1.19 - 2026-11-23

<!-- whats-new
zh: 提问卡和早安消息更好读；手机上的任务页重新做了
en: Clearer questions and morning notes; the task view on phones, redone
-->

**Questions and the morning note**
- Every question reads the same way everywhere: one main button that says what happens, then
  Not now, Reply and Ask me later; what happens if you don't answer is said once, in the card.
- Offers in the morning note sound like your partner: what it noticed, then what it would do.
- Sources wrap instead of running off the card, and long titles are never cut mid-word.

**An opened task on your phone**
- The top says where it stands and what it is waiting for, with the pull request one tap away.
- The share button shares a few plain lines anyone can read: the task, where it stands, its last
  report and links. More holds the computer, folder, branch and changes.
- A provider error shows as one line with its code; the full text is behind "Why".
- The workbench opens only for the task you opened it on.

## 0.1.18 - 2026-11-23

<!-- whats-new
zh: 伙伴看得到额度和在做的事，自己判断换谁接着做
en: Your partner sees quotas and live work, and decides who carries on
-->

**Your partner sees more, guesses less**
- It sees which agents have used up their quota and until when, which have room left, what is
  running where, and what you chose for when a quota runs out.
- Opening work again replaces the old task it names: a failed one is set aside, a finished one
  leaves On hand, one still running is left alone.
- It decides how much care a task needs itself, instead of reading it from a few words.
- The quota reset time it tells you is the real one.

## 0.1.17 - 2026-11-22

<!-- whats-new
zh: Antigravity 能用了；开 agent 信箱点一下选空间
en: Antigravity works now; open an agent's mailbox with one tap
-->

**Antigravity**
- Tasks on Antigravity (Gemini) start and work: the tools Ducter gives every agent now follow
  each model family's rules, checked for every tool.
- Trying again on a task that couldn't start where it was put lets your partner place it again,
  fetching the code there first, instead of reopening the same missing folder.
- What your partner says about where it opened a task is what actually happened.

**Agent messaging**
- Opening one of your agents' mailboxes happens in place: your Nowledge Mem spaces as choices,
  with the one your partner listens in already picked, so it's one tap. No typing a space name.
- Your partner knows which of your agents' mailboxes are closed, and that everything goes
  through the same Nowledge Mem.

## 0.1.16 - 2026-11-22

<!-- whats-new
zh: 伙伴按你说的地方做事，缺代码先在那台拉好
en: Your partner works where you said, fetching the code there first
-->

**Where work happens**
- Your partner sees which agents each computer has and which code is on it, and decides where a
  task goes from that.
- What you said about where ("only on hel", "not on my Mac") is remembered for that work and held
  through every retry and every fix.
- When the code isn't on the computer yet, Ducter fetches it there first and starts, instead of
  failing or quietly moving the work elsewhere.
- When a task stops without reporting back, your partner gets the facts and decides what to do.

## 0.1.15 - 2026-11-22

<!-- whats-new
zh: 手头的事一眼看清，手机单手好用；刷新不再白屏
en: On hand at a glance, easy one-handed; no more blank page on reload
-->

**On hand**
- One ledger: a line on top, then each task on one row: what it is, why it stopped in your
  partner's words, and the fix in the same place on every row.
- On a phone: the task, the reason, one quiet line, and the fix as one full-width button.
- No more meaningless line counts beside projects, no duplicate projects, no titles cut twice.
- A task Ducter is fixing by itself shows as working, not as something for you.
- The same failure tried several times reads as one line: tried 3 times.

**On your phone**
- The web app no longer stays blank after a reload or in a new tab. If it can't reach your home,
  it says so with Try again.

**Settings**
- Notifications shows what a message will look like for each choice.
- An account source that's down says so once, with Try again.
- To-do sources, Chat apps, Passwords & cards and About each start by saying how things stand.

## 0.1.14 - 2026-11-22

<!-- whats-new
zh: 任务开不起来时自己想办法；真要你出手就说清楚为什么
en: Tasks that can't start fix themselves first, and say why when they can't
-->

**When a task can't start**
- Ducter first tries the fix itself: another computer that has the code, a fresh copy of the code
  where the task was to work, or one more try a moment later. Your partner then looks for another
  way, and asks you only when nothing works, once, with the one thing you can do.
- When it does reach you, the task says why in plain words, with the fix as its button: fetch the
  code onto that computer, choose a folder there, install or sign in to the agent, update Ducter
  there, or move it to the computer you named.
- Before opening a task in a folder, your partner checks that the folder is there.
- Tapping Try again twice no longer starts the task twice.

**For people who run Ducter**
- `ducter repairs` shows, week by week, what failed, what Ducter fixed by itself, and what
  reached you.

## 0.1.13 - 2026-11-22

<!-- whats-new
zh: 一眼看清哪些 agent 能找到伙伴，断了就给修法
en: See which agents can reach your partner, and fix a broken link
-->

**Agent messaging**
- Settings › Agent messaging draws who can reach whom: both ways, one way, or not yet. A link
  that only works one way says why, with the fix as its button.
- Each of your agents has its own thread of exchanges: what it asked, what your partner did,
  and how it ended.
- What each kind of agent may ask your partner is spelled out; a teammate's agent can only ask.
- A request from one of your agents is named as yours, and isn't said twice in the conversation.
- When your own agent asks only how things stand, your partner just answers, without asking you.

## 0.1.12 - 2026-11-22

<!-- whats-new
zh: 手头的事变成伙伴的简报；设置先看全局概览
en: On hand reads as your partner's brief; Settings opens on an overview
-->

**On hand**
- Your partner's brief comes first: what just finished, the one thing it needs from you with the
  real fix as the button, and what comes back next. What it says there isn't repeated below.
- A stuck task says why in plain words: signed out, a computer offline, out of quota (with
  another agent ready to take over), a permission, or a plain failure.
- Running tasks show their steps as a track that grows; a group shows how far along it is.
- On a wide window, the side shows what the focused task is doing right now.
- Done today means today; the strip of counts is gone; GitHub is one offer with one button.

**Settings**
- Settings opens on an overview: how things are, anything that needs you with its fix, your
  computers and phones and what each is doing, and where your accounts live.
- Each page starts with your partner saying how things stand there.
- Rows keep their words beside the control on a phone; choices that don't fit stack; quiet
  hours are picked the same way everywhere; "解除连接" is now "换个账号".

## 0.1.11 - 2026-11-22

<!-- whats-new
zh: 记忆页能直接回答 Mem 的疑问；插件有新版会说
en: Answer Mem's questions from Settings; plugin updates shown
-->

**Memory**
- When Nowledge Mem finds two memories that disagree, or learns a rule from how you work, Settings
  › Memory asks you, with Mem's suggestion as one tap. Unanswered, Mem keeps things as they are.
- The rules every AI connected to Mem follows are listed there, and each can be turned off.

**Your agents**
- When Mem's plugin for one of your agents has a newer version, or is installed twice, Settings ›
  Memory says so on that computer's row, and one tap sets it right after you see what will change.

## 0.1.10 - 2026-11-22

<!-- whats-new
zh: 用 Codex 当伙伴更靠谱；新命令看主动提议的效果
en: A steadier partner on Codex; see how its offers land
-->

**Your partner on Codex**
- A partner running on Codex no longer stops after saying what it is about to do: the task opens,
  the reply reads as one message, and cards and lists show as cards and lists.
- One request opens one task, even when the model asks twice.

**Memory and Agent messaging**
- Things you told Nowledge Mem come back as offers more often, asked the way Mem searches.
- When Agent messaging has been turned off in Nowledge Mem, Ducter says so instead of showing an
  empty inbox.

**For people who run Ducter**
- `ducter check` runs the live checks against your own accounts and devices, read only where it
  can be, and asks you for the step only you can do.
- `ducter proactive week` shows how your partner's offers landed each week: shown, opened, taken
  up, replied to, and what it now offers more of.

## 0.1.9 - 2026-11-21

<!-- whats-new
zh: 主动提议更大方却不打扰；找任务更准；远程电脑也能加文件夹
en: More offers, fewer interruptions; sharper finding; folders on any computer
-->

**What your partner offers**
- Morning messages carry more of what it noticed, three in full and a few more folded, and none
  of them waits for you: no card to clear, no count, they fade by the next morning. Interruptions
  stay rare. What you take up is what it offers more of.
- It also thinks of what comes next after finished work, something you told Nowledge Mem that
  matters today, and things you said you'd look at, each saying where it came from.

**Tasks and finding**
- A finished or failed card can be taken off On hand, with undo.
- Handing over finds what you meant: things already handed over are shown with their state, a
  one-letter-off name is read as the right one, and words for Ducter stay out of the search.
- ⌘K forgives a typo and finds by initials, shows where a task stopped beside the list; a task
  shows ‹ 3 / 9 › and ⌃1–⌃9 jumps; ⌘/ lists every key. An old task no longer shows as working.

**Your computers**
- Add a folder on any of your computers, the home server included: pick the computer, browse its
  folders through Ducter with keys and a breadcrumb, or clone a repository there.
- An opened task can be compact: ⌘⇧D, or Settings › Look & sound.

**Settings**
- Memory and Agent messaging read as one story: the switch at the top, who can reach your partner
  before what happened, and a word from your partner when you forget or change something.

**Everywhere else**
- Text follows your system text size on the iPhone, all the way up.
- The first time you meet something new, one quiet line under it says what it does.

## 0.1.8 - 2026-11-21

<!-- whats-new
zh: 免费额度会精打细算；iPhone 上字号和键盘更顺手
en: Free keys spent wisely; iPhone text size and keyboard done right
-->

**On a free key**
- Ducter knows how much of a free key's day is left, keeps it for your own conversation first,
  and when it runs out says when the provider resets it, not a guess. Settings › Partner shows
  roughly how many are left today.

**On the iPhone**
- Your text size setting is followed, the keyboard no longer pushes the page up, Chinese replies
  wrap the whole bubble, and small buttons are easier to tap.

**Agents and tasks**
- Tasks Ducter runs on pi or Antigravity can now message your other agents through Nowledge
  Bridge, after one Send.
- A result is held for one check at most; the mini window shows what another AI noticed and when
  your partner is waiting for its credit; Talk hands-free says so when nothing can answer yet.

## 0.1.7 - 2026-11-21

<!-- whats-new
zh: 记下了什么会说一声，说「别记这个」就撤回；设置更好看好用
en: See what it kept and say "forget that"; settings that show what they do
-->

**What it remembers about you**
- When your partner keeps something about you, it says so once under its reply, with 别记这个
  to take it back; saying "别记这个" works too.
- Ask "你都记得我些什么？" for a short, warm answer from Nowledge Mem, and correct anything wrong.
- Agent messaging checks who can reach your partner with Nowledge Mem's own contacts, and a
  message that points at something in Mem shows what it is.

**Settings**
- Notifications shows the notification it would send; This phone and This computer preview their
  look; the reply language speaks a line in it.
- Long choices are a dropdown, quiet hours use 24-hour time, each to-do choice says what it does,
  and rows on a narrow Mac window no longer squeeze their words.

**Small things**
- Talk hands-free shows a card's words once; the phone header reads on one line; an open app
  follows your Mac's light or dark look; icon-only pay buttons are refused too.

## 0.1.6 - 2026-11-21

<!-- whats-new
zh: 放手说：点一下麦克风，像打电话一样聊
en: Talk hands-free: tap the mic and talk like a call
-->

**Talk hands-free**
- Tap the mic once and talk turn by turn, like a call, while you cook or walk. It hears when
  you've finished, answers briefly out loud, and stops when you speak over it. Cards are asked
  aloud and answered with 好 or 先等等; paying is still only a tap. Holding the mic works as
  before.

**Small things**
- Replying to a line that waits for you answers its question.
- Done for you names your saved details in your language.
- A handed-over to-do says its size once, not twice.
- Agent messaging fits a phone; the key field clears once a key works.

## 0.1.5 - 2026-11-21

<!-- whats-new
zh: 文档拿回来就能发；没有订阅也能马上聊；界面更干净
en: Documents ready to send; start talking without a subscription; a calmer look
-->

**Documents to send**
- Ask for a PDF, a deck or a Word file and it comes back ready to send: every page is checked
  for text running off the page, blank pages, missing Chinese fonts, placeholders and the page
  count you asked for, and fixed before you see it. Office files open as pages you can flip.

**Your first answer, without a subscription**
- No key yet? Ducter shows one way to get one for where you are (a free Gemini key, or Kimi in
  mainland China), in three steps. Paste it and it checks itself, sets itself up, and answers
  what you already said.

**Everywhere else**
- Calmer notes under messages and cards: a line, not a colored box; only the state itself in
  color.
- A deck's preview shows the whole first slide.

## 0.1.4 - 2026-11-21

<!-- whats-new
zh: 帮你买到付款前一步；额度用完也不冷场；Mac 小窗陪在手边
en: Errands up to checkout; never quiet when credit runs out; a Mac mini window
-->

**Errands, up to the checkout**
- "Buy the three things in my cart" or "book the train next Friday" runs in Ducter's own browser
  on the computer that's signed in to the site, and stops at a card with what, how much and
  where. Paying is always your own tap, in the live page; Ducter can't press pay for you.
- When a site wants you for a step (a code, a check), the same page opens for you live, and the
  errand carries on after.

**Always an answer**
- When the AI your partner thinks with runs out of credit or is busy, another one you're signed in
  to answers right away, said once, and it switches back at the reset. If none can, it tells you
  when it will answer and replies in order then.

**Another AI looks it over**
- Before a bigger code change or anything going out is shown to you, a second AI checks it against
  what you asked; what it still finds is written on the card. Say "这类不用复查" to skip a kind.

**On the Mac**
- Mini window: your partner beside your work, its one line, what waits for you, and a field to
  talk. ⌃⌥⌘Space or the menu bar.

## 0.1.3 - 2026-11-21

<!-- whats-new
zh: 设置更顺手；看得到谁能找到你、消息送到没有；小应用开门就好用
en: Smoother settings; who can reach you, what got through; apps that start useful
-->

**Nowledge Mem and other agents**
- Agent messaging shows, for each AI tool you use, whether it can reach your partner, and when it
  last did.
- A message that hasn't gone yet says so (sending, not confirmed, not sent) instead of vanishing.
- When an answer leans on an earlier conversation you had with another tool, it says which one.

**Things that keep going**
- Ask how a loop is doing and get one line: how often, the next round, whether it's on time.
- If its computer is asleep and another is awake, run it there with one tap.

**One message, several things**
- Reply to just one of the lines under your message; what finished first is never lost or said
  twice after a restart.

**Small apps**
- A new app opens to a useful first screen with the first entry ready, and what you already told
  Ducter goes into the app's data.

**Everywhere else**
- Settings: one shape for every choice, a single command to copy when a tool is missing, and a
  calm outline while a page loads.
- Chinese wording reads more naturally: counts use the thing's own word.

## 0.1.2 - 2026-11-20

<!-- whats-new
zh: 交待办能听懂是谁的；循环任务不再悄悄停；一句话交代好几样
en: Hand-over finds what you meant; loops never quietly stop; several asks at once
-->

**Handing over to-dos**
- "100gle 分配给我的 UI 走查问题" finds exactly those: who opened it, who assigned it, you, a
  repository, a number or a time are read first and shown as chips you can remove; only the sure
  ones are ticked, at most ten, and a name nobody has is said instead of guessed.

**Things that keep going**
- A task that runs in rounds keeps going until you stop it: a round that finishes never ends it,
  and a missed round comes back on its own, after a restart or an upgrade too.
- The Ongoing card says when one isn't on time (its computer asleep, out of credit, three rounds
  failing) with Run now, and you can change how often it runs; or just ask how it's doing.

**The conversation**
- Say several things in one message: each shows as its own line under it, done or waiting, with
  one word when they're all done.
- While it works, the partner acts out the step it's on, with a line in your words.

**Everywhere else**
- Small apps open with the answer first, filled from what you said.
- Settings say less; the device card and every menu share one look.
- Replies to agents on Nowledge Mem are no longer lost when Ducter restarts.

## 0.1.1 - 2026-11-20

<!-- whats-new
zh: 交出去的待办能顺利开工了；可以自己建分类；支持 Antigravity
en: Handed-over to-dos start reliably; make your own subjects; Antigravity joins
-->

**Handing over to-dos**
- A hand-over now starts: each task works in its own place named after its issue, a leftover lock
  is cleared, and if something still stops it, the card says why with a button that fixes it.
- A task is named after its own to-dos, and "What you handed over" shows your words, not the
  instructions given to the agent.
- "Comment on the issues first" in your note is done before the work starts.
- Make your own subjects: new, rename, merge, move a to-do in or out, or just say it.

**Antigravity**
- Antigravity can do tasks for you on your Mac or a server: Ducter tells you if only the desktop
  app is there, installs its command line, signs in from any device, updates and signs out. Its
  tasks get your Mem's context and save their threads, like the others.

**Ducter itself**
- New words for what Ducter is: a personal AI for builders, running your AI agents on your own
  computers or servers.

## 0.1.0 - 2026-11-20

<!-- whats-new
zh: 说一次"直接发"，评审就不再问你；小应用有了自己的家
en: Say "just post them" once and reviews stop asking; your apps get a home
-->

**Without asking**
- Tell Ducter once that something may happen without asking, like posting your PR reviews, and it
  keeps that: routines post directly and list each one in Done for you. Settings › Partner shows
  what you've allowed, with Take back. Payments, passwords and anything an untrusted source asks
  for always wait for you.

**Your apps**
- Small apps have their own place: one tap from the top bar, each with what's in it and when it
  changed; rename, change by asking, go back to an earlier version, pin, or delete with undo.
- A new app about something Ducter knows opens already filled in (a trip from your bookings), with
  the total first and Ducter's own clay look. The app window on the Mac has its own edit box.

**Other agents (Nowledge Bridge)**
- Works end to end with your own terminal sessions on Nowledge Mem 0.10.121: hand work to Ducter
  and get the result back, ask an open session something and hear its answer, one follow-up when
  it goes quiet.

**Mac**
- Screen readers read whole words; a card's expiry shapes as you type; the window never changes
  page on its own.

## 0.0.99 - 2026-11-20

<!-- whats-new
zh: 定时审查可以变成一个随时最新的看板
en: A review routine can keep a board up to date
-->

**Small apps**
- A routine can keep a small app up to date. After a review routine has run a few rounds, Ducter
  offers once to turn its reports into a board: every PR waiting on you, its checks, what was
  found, and the draft, always current on every device. Rounds with nothing to ask stay quiet.

**Fixes from walking the Mac app**
- What Ducter says after you change a setting appears right under the row you changed.
- On hand shows your to-dos even when no task is running.
- Agent communication stays open while it connects, so a failure shows why.
- Adding a key says which field is missing; small apps have their own icon in Find anything.

## 0.0.98 - 2026-11-20

<!-- whats-new
zh: 一句话让 Ducter 给你做个小应用
en: Ask Ducter for a small app of your own
-->

**Small apps**
- Say "make me a little app to track this trip's expenses" and Ducter makes one right there: it
  opens on the Mac, the web and your phone with the same data, and it's kept in Made for you.
- Change it by saying so ("budget is 3000, turn red when over"); go back to an earlier version if
  you'd rather.
- An app can ask Ducter something; the question shows in your conversation, labelled with the
  app's name, and the answer goes back into the app. It can't reach the internet, and anything
  that would go out to the world still waits for your Go.

## 0.0.97 - 2026-11-20

<!-- whats-new
zh: 设置里每一步都有回应，手机上更好点
en: Settings answer every step, and are easier on a phone
-->

**Settings**
- Every change says one plain line back: a disconnect, a stopped account, a new name.
- On a phone, a card's expiry takes just the digits (0829), forms put the cursor where you type,
  every button is easy to tap, and sheets stay above the keyboard.
- Connecting Telegram or WeChat for the first time gets a small welcome; reconnecting an old
  Telegram bot shows how to find it again.

## 0.0.96 - 2026-11-19

<!-- whats-new
zh: 一些稳定性修复
en: Steadiness fixes
-->

**Fixes**
- After Ducter stops or restarts, nothing left running tries to read its closed database.

## 0.0.95 - 2026-11-19

<!-- whats-new
zh: 等你回的信带着写好的回复，点一下就发
en: A reply you owe comes with a ready draft
-->

**Looking out for you**
- When someone is really waiting on your reply, Ducter says so with a reply already written, in
  the thread's language and your own voice, with anything you should check first named above it.
  Edit it in place; it's sent only when you say Go, and you have 30 seconds to take it back.
- It speaks up less: only for a real person who asked something, recently, that you haven't
  answered anywhere. Notifications, no-reply senders and old threads stay quiet.

## 0.0.94 - 2026-11-19

<!-- whats-new
zh: 你说的偏好当场生效，不用再点一次
en: What you say you prefer takes effect at once
zh: 读不了的账号会直接告诉你
en: An account that can't be read now says so
-->

**Your partner**
- Say how you want a kind of work done ("don't use Claude Code for travel") and it's kept as a
  rule the moment you say it, in your words, on the partner page. Tasks opened right after
  already follow it. No card to confirm.

**Accounts**
- An account Ducter can't read stops being tried and says why on its row: not supported yet, or
  reconnect it. Brief hiccups back off quietly instead.

**Other agents (Nowledge Bridge)**
- Works with Nowledge Mem 0.10.121: one inbox per identity, read once; new mail is heard as it
  arrives. If Mem also notifies you about the same mail, the page says so once.

**Settings**
- Every pane checked against a real setup (many devices, accounts and models): fewer repeated
  lines, the important sentence first, cards told apart by their last four digits, Disconnect asks
  first on the web too, and update times follow your quiet hours.

## 0.0.93 - 2026-11-19

<!-- whats-new
zh: ⌘K 找到以前任何一件事，接着做或从某一步重来
en: ⌘K finds any past task; continue it or redo from a step
zh: 交出一批待办时先用一句话说要哪些
en: Hand over to-dos by saying which, in one sentence
-->

**Every task stays open**
- ⌘K: Find anything. Type a few words and any task, on hand or done, shows up with where it ran,
  what it ended with, and what to do next: open it, carry on, or start a new task from one step.
- Past tasks filters by computer and by how it ended, and shows where a task stopped.
- Say it instead: "carry on last week's compaction PR", "redo step 3 with Codex". If two tasks
  match, Ducter asks which one.

**Handing over**
- The hand-over sheet opens on one question: what to hand over. Say "the memory distill ones,
  don't touch the database" and it finds them, ticks them, and keeps your note.
- A repository is found on the computer that has it, and cloned where none does. A task that
  can't start says why, with a button that fixes it. "Carefully" means it thinks harder.

**Looking out for you**
- Different sources disagreeing about a plan (the calendar says Saturday, a newsletter says
  Friday) are said once, with what isn't known yet, and filled in when it is. "How did you know?"
  shows each source and its link.
- Cold sales pitches no longer count as waiting for your reply.

**Routines**
- A review routine's drafted reviews wait under Waiting for you, one card a round.

**Devices**
- Each device says what it is to Ducter, what you can do, and three short promises; the rest is
  folded away. The map never clips a name.

**Fixes**
- On the Mac, a long list of partner models wraps instead of squeezing the title.
- Sheets on the Mac stay below the window's title bar.

## 0.0.92 - 2026-11-19

<!-- whats-new
zh: 记忆只在一台连一次，别的电脑上的任务也记得你
en: Connect Mem once; tasks on every computer remember you
zh: 定时的事不再一遍遍说"没有新的"
en: Routines stop repeating "nothing new"
-->

**Nowledge Mem**
- Connect Mem once, on the computer Ducter runs on. Tasks on your other computers use that same
  memory, with nothing to set up there; Claude Code tasks get Mem's own plugin for that session.
  A task's access ends when the task does, and Mem's key never leaves your home computer.

**Routines**
- A routine has one timer: a restart or a nudge no longer starts extra rounds.
- A round with nothing new stays quiet. When it does speak, it says where everything stands.
- Anything meant for other people, like a PR review, is drafted first and asked about once a round.

**Fixes**
- A few words that were missing on the web now show (a computer you can't reach, collapsed steps).

## 0.0.91 - 2026-11-19

<!-- whats-new
zh: 伙伴能换成 Codex 的任何模型，比如 Astra
en: Pick any of Codex's models for your partner, like Astra
-->

**Your partner**
- Settings › Partner lists the models your AI agent actually offers on your computer, so a
  Codex-only setup can pick GPT-6.2-Astra or any other. It takes effect from your next message.
- Or just say it: "switch to astra". If two models match, it asks which; if none does, it says so.

## 0.0.90 - 2026-11-19

<!-- whats-new
zh: 一次交出一组待办：先说几句，再出个方案
en: Hand over a set of to-dos with a note and a plan
-->

**To-do sources**
- Pick a subject ("memory distill") and every to-do about it comes up, found by meaning across
  Chinese and English. Hand them over in one sheet: a note for all of them, a note for one, where
  they run and how: plan first, as one task, one after another, or side by side.
- Plan first reads them all, changes nothing, and comes back with a plan: what is already fixed,
  what belongs together, what goes in order. Nothing starts until you say Go.
- When the group is done, review it together: every PR, its checks and the comment to leave, sent
  with one Go.

**Faster**
- Long tasks open and scroll faster: hiding keys and passwords in what a task shows now takes a
  fraction of the time.

## 0.0.89 - 2026-11-19

<!-- whats-new
zh: 模型和思考深度合成一个，拖一下就换
en: Model and effort in one chip; slide to change
-->

**Tasks**
- Under a task's box, one chip says its model and how hard it thinks; tap it for a card with an
  effort slider (only the levels that model has), a way back to the default, and the model list.
- On phones, the context card and the new card always stay on screen.

## 0.0.88 - 2026-11-19

<!-- whats-new
zh: 找回 Ducter 给你做的文件和表格
en: Find what Ducter made for you
zh: 手机上 GitHub 链接用你已登录的地方打开
en: On phones, GitHub links open where you're signed in
-->

**Made for you**
- Ask for something Ducter made ("the itinerary from last week", "the visa PDF") and it's put
  right under the answer. Past tasks has a new tab, Made for you: files, pictures, tables, charts,
  lists and links, by day.

**Nowledge Mem**
- On a computer whose own Nowledge Mem is too old to sign in, the card says so and installs a current
  copy for Ducter's use; your pasted prompt is never sent to the old one and stays in the box.

**Phone apps**
- Links to GitHub and other sites open with your phone: the GitHub app if you have it, otherwise
  your own signed-in browser.
- An opened task's head, its summary and its evidence fit a phone; On hand's counts no longer
  overflow; a done task says its PR or issue instead of a bare site name.

## 0.0.87 - 2026-11-19

<!-- whats-new
zh: 把清单、表格置顶，伙伴帮你一直改着
en: Pin a list or table; your partner keeps it current
zh: 要你定的事可以晚点再问
en: Put a decision off: ask me later
-->

**Conversation**
- Pin a table, chart or checklist from a reply: it stays at the top of the conversation, ticks
  are kept on every device, and asking for a change updates it in place.

**Decisions**
- "Ask me later" on a card puts it off until tonight, tomorrow morning or a time you pick. Nothing
  happens in between; when it comes back it waits for you to see it before any default runs.

**Look**
- An AI agent without its own mark reads clearly on dark cards.

## 0.0.86 - 2026-11-19

<!-- whats-new
zh: 查天气、版本这类一个数，二十秒带出处
en: One live fact in about twenty seconds, with its source
zh: 你说过的偏好照着做，问一次要不要记成规则
en: What you said before about who does what is followed
-->

**Conversation**
- Ask for one live fact (the weather, a version, a price) and your partner looks it up on the
  web beside the conversation: about twenty seconds, with where it found it, and no task.
- Anything more on the web (reading a page, comparing, today's news, a sign-in) is a browsing
  task. Your partner itself never reads a web page.

**Tasks**
- Something you already said about who does which kind of work ("don't use Claude Code for
  bookings") is followed even if it was never saved as a rule; the task says so, and your partner
  asks once whether to keep it as a rule.

## 0.0.85 - 2026-11-19

<!-- whats-new
zh: 接着你在别的电脑上开的 Claude Code / Codex
en: Carry on your own agent sessions on your other computers
-->

**Tasks**
- Ask your partner to carry on a Claude Code or Codex session you started yourself on another of
  your computers: say yes once on that computer's card ("Read what they leave"), and it finds the
  session there and carries it on in its own folder.

**Fixes**
- Two checks that failed only on a busy machine now wait long enough.

## 0.0.84 - 2026-11-19

<!-- whats-new
zh: 看得到 Mem 好不好；插件一步装上
en: See how Mem is doing; its plugin in one step
zh: 要用你的登录就换到那台电脑接着做
en: A follow-up moves to the computer with your sign-ins
-->

**Memory**
- Settings › Memory says whether Nowledge Mem is well, and when it isn't, the one thing to do:
  update, look again, sign in again, or connect an AI agent.
- The Mem plugin goes into Claude Code and Codex with Mem's own command, no task needed; the
  suggestion in the conversation closes itself once it's in.

**Tasks**
- A follow-up that needs your own sign-ins moves its task to the computer whose Chrome has them,
  and carries on there with what it already found.
- Ask your partner to carry on a Claude Code or Codex session you started yourself on the home;
  it looks once, says what it read, and won't take one that's still open.

**Mac**
- Moving to On hand is smoother, and moving text stays sharp.

**Settings**
- Faded marks for things not set up stay readable in both themes; the versions row in About is
  laid out like the others; the hold-to-talk key says what it does.

## 0.0.83 - 2026-11-19

<!-- whats-new
zh: 接着说的事接着原来那件做
en: A follow-up carries on the task it follows
zh: 跑腿交给快的；说别用谁就记成规则
en: Errands go to the faster model; "not that one" becomes a rule
-->

**Tasks**
- A follow-up goes to the task it follows, done or not: the same session, browser sign-ins, files
  and branch, errands as well as code. Say "start a new one" when you want a fresh task.
- Errands (booking, comparing prices, forms) go to a faster model by default, keeping the
  strongest for code; your partner says so once. If the faster one can't finish, the strongest
  takes over by itself.
- Say "don't use Claude Code for this kind of thing" and it is saved as a rule right away, shown
  in Your rules with its own mark.
- A task moved to another AI agent while it waited for you carries on at once.

**Devices**
- DeepSeek Harness end to end: found in its Mac app, signed in with your DeepSeek account or a
  key, installed from a device card, and updated by its app.

## 0.0.82 - 2026-11-18

<!-- whats-new
zh: 连 Mem 直接贴整段；认得 DeepSeek Harness 应用
en: Paste Mem's whole connect prompt; DeepSeek Harness app found
-->

**Devices**
- Nowledge Mem on a computer for tasks: paste everything Mem's Connectors page copies (Any AI
  agent, "Generate connect link & copy prompt"). An expired or used one says so, and you can
  paste a fresh one right there.
- DeepSeek Harness installed as the Mac app is found, with its sign-in.

**Agent messaging**
- When Nowledge Mem can't read a mailbox for now, Settings says so once, and Ducter checks less
  often until it can.

**Fixes**
- A line on the Mac no longer shows stray text like "%!(EXTRA …)".

## 0.0.81 - 2026-11-18

<!-- whats-new
zh: 伙伴知道你这几天在忙什么
en: Your partner knows what you're focused on
zh: 修好：消息多了以后新消息看不到
en: Fixed: new agent messages missed behind older ones
-->

**Memory**
- With Nowledge Mem, your partner knows the day's focus from your own notes and weighs things
  by it, without saying it read them. The morning note puts what matters to your focus first.
- Ask how you solved something with another AI tool and your partner looks through your past
  conversations too.

**Agent messaging**
- Fixed: once more than twenty messages had come in, newer ones from your agents could go
  unseen. Every message is read now.

## 0.0.80 - 2026-11-18

<!-- whats-new
zh: 加的电脑也装上 Mem，在那儿做事也记得你
en: Added computers get Nowledge Mem and remember you too
zh: 设置页更清爽：聊天软件点了才展开
en: Calmer Settings: chat apps open their steps when you ask
-->

**Devices**
- A computer you add for tasks can have Nowledge Mem too: install it from the card, sign in with
  a link, and the AI agents there work with the same memory as your partner. No admin rights
  needed.

**Settings**
- Chat apps you haven't set up are one line each, with Set up; the steps open in place.
- To-do sources, Your partner, This computer and Where it runs read more evenly: notes sit under
  their headings, every choice says what it does, and rows line up.

## 0.0.79 - 2026-11-18

<!-- whats-new
zh: 一块工作的几件任务排成一组
en: Tasks that are one piece of work, as one group
-->

**On hand**
- When your partner splits one request into several tasks, they appear as one group: a card with
  each task in order, how many are done, and which is in progress.
- Tasks in a group that work in the same folder run one after another, each starting from the
  last one's work, instead of all at once. Switch a group to run side by side whenever you like.
- If one doesn't finish, the group stops and asks: try it again, skip it, or drop the rest.
- Say "put these together" to make a group, or select tasks on the web and choose Put in a group.
  Ungrouping keeps every task.

**Agent messaging**
- With Nowledge Mem 0.10.120 or later, your partner knows which of your agents wrote to it and
  which message answers its question. Settings offers the update when yours is older.

## 0.0.78 - 2026-11-18

<!-- whats-new
zh: 待办会理成一堆，看着它变小
en: Your to-dos sorted into a pile you watch shrink
zh: 加的电脑自己装好 AI；更新有进度
en: Added computers install their AIs; updates show progress
-->

**On hand**
- Your open to-dos are sorted for you: the ones your partner could do, the ones that need your
  call, the ones you might close, and the ones that can wait. A clay pile shows how many are
  still open and gets smaller as they go.
- Hand several over at once; three run at a time. Decide the rest one question each, with a
  suggestion marked.
- Close a batch only after seeing every line that will be left on each; keep any open. Every
  close is in Done for you and can be reopened on GitHub.
- A pull request waiting for your review is read first: the card says what stood out, and the
  comments go out only when you say so.
- The morning note can offer three to-dos it can clear today.

**Devices**
- A computer you add asks which AIs it should have, installs them itself (no admin rights
  needed), and signs them in from the card: Codex with a code, Claude Code with a paste.
- An AI you install yourself on that computer shows up within seconds, wherever it was
  installed (nvm, fnm, `~/.local/bin`, Homebrew…).
- Updating an AI shows how far the download is, says when it's slower than usual, and can be
  stopped. The installed version stays usable until the new one is in place.

## 0.0.77 - 2026-11-18

<!-- whats-new
zh: 任务框下直接换模型和思考深度
en: Change a task's model and effort under its box
zh: 待办上了手头的事；文件链接能打开了
en: Your to-dos on On hand; file links open in Ducter
-->

**Tasks**
- Under a task's box, the model and the effort it thinks with are always in sight. Tap either to
  change it from the next turn.
- A link to a file the task made opens in Ducter's viewer, fetched from the computer it is on,
  with the Markdown laid out. If it can't open, it says why.
- A task that checks on something every so often shows one number: when it looks next. The model
  shows by its own name.

**On hand**
- Your GitHub issues and Obsidian to-dos have a group of their own: the few worth a look, and the
  rest folded beneath. Hand one over in a tap. The counts in Settings take you there.

**Devices**
- One Add a device entry: choose whether it's for talking to Ducter or for doing tasks.
- Add a computer for tasks is drawn in clay, waits with you, and says when it joins. On the Mac it
  no longer waits forever for its line.
- The words say what each computer does: "Ducter runs here", "Helps <your partner> with tasks".
- A task you ask to run on a computer with no AI agent signed in says so, instead of running
  somewhere else.

## 0.0.76 - 2026-11-18

<!-- whats-new
zh: 待办来源数对了：557 件，等你 review 的另算
en: To-do sources count right, with reviews apart
zh: 任务的汇报写给人看；能换 6.2 新模型
en: Task reports read plainly; switch to 6.2 models
-->

**To-do sources**
- GitHub shows how many open issues and PRs are yours, and how many PRs wait for your
  review. A look that didn't work says so, with Try again, instead of showing 0.

**Tasks**
- Reports are written for you: the result first, in plain words, only what changed. A task
  watching for something that found nothing says it in one line. Saved progress is one quiet
  line.
- Codex's newest models are in the list as soon as Codex has them. Ask the partner to move a
  task to another model, or pick it under Switch who does it.

**Agent messaging**
- It says what it is: any agent connected to Nowledge Mem, such as Claude Code, Codex or
  Grok Build, can message Ducter through Nowledge Bridge. A sender without a name shows as
  one, not as a blank.

## 0.0.75 - 2026-11-18

<!-- whats-new
zh: 待办来源能挑仓库和文件夹
en: Pick which repos and folders To-do sources read
zh: 一堆小地方更顺了
en: Many small things now read right
-->

**To-do sources**
- Choose which GitHub repositories, and which Obsidian folder or tag, it looks at. The pane
  has its own picture.

**Smaller things**
- Words held for later say they go with your next message.
- The "changes can be undone until…" line is said once per task, not on every report.
- With memory held off by the person running Ducter, Memory says so instead of a switch that
  does nothing.
- A long waiting line fits its row; jumping to a point in a task lands below the header.
- The share picture shows an errand done.

## 0.0.74 - 2026-11-18

<!-- whats-new
zh: 把家里的服务器借来干活，一行就好
en: Lend a home server to Ducter in one line
-->

**Lend a computer**
- Your devices › Lend a computer gives one line to paste on another Mac or Linux server: it
  installs Ducter, joins your home and keeps running. The app shows it arriving, with its
  name and the AI tools signed in there.
- It only needs to reach your home, so a server on your home network works without a public
  address or any VPN.
- Say "add my NAS" and the partner opens the same card. Get started and the docs have it too.

## 0.0.73 - 2026-11-18

<!-- whats-new
zh: 连 GitHub 一步步来，不用碰终端
en: Connect GitHub step by step, no terminal
zh: 更新以后能看到改了什么
en: See what changed after every update
-->

**To-do sources**
- GitHub is always there to connect. Connect adds GitHub's own tool if the home needs it,
  shows a one-time code with Copy and Open, and turns the source on once you approve. Every
  failure says what happened and offers one next step.

**What's new**
- ducter.ai/changelog shows the latest three releases and every one before them.
- Every update card has See what changed, and after an update the partner tells you once
  what it brought.

**The site**
- Plainer words throughout, a new share picture, and one way of naming Apple silicon Macs.

## 0.0.72 - 2026-11-17

<!-- whats-new
zh: 待办来源：接上 GitHub 和 Obsidian 的待办
en: To-do sources: your GitHub issues and Obsidian tasks
zh: 你对任务说的话，伙伴都看得到
en: The partner sees what you told a task
-->

**To-do sources**
- Settings › To-do sources connects your GitHub issues and Obsidian Tasks. The partner offers
  what's new and you pick; nothing starts by itself. A task shows where it came from.
- What the item is stays with GitHub or Obsidian; how it's done stays with Ducter. Commenting
  on an issue asks first; an Obsidian line is ticked when the task is done.

**The partner**
- It sees what you said to a task directly, and never offers to undo what you asked for.
  A card that deletes something never defaults to deleting.

**Moving around**
- Switching from one task to the next cross-fades in place; the title no longer flies in.

**Android**
- A failed update is offered again when you reopen the app, says why, and offers the
  browser instead. Settings can check for this phone's update.

**Your other agents**
- Only your own home connects to Nowledge Mem by itself; a test home never does.

## 0.0.71 - 2026-11-17

<!-- whats-new
zh: 停下以后你一开口，它就能再借手机
en: After Stop, ask and it can borrow your phone again
zh: 用手机的任务说清在你的手机上
en: A phone task says it works on your phone
-->

**Your phone**
- A task using your phone says so in its header; a paused loan is explained in the page, not
  squeezed into the title bar.
- After you Stop a loan, your own message in that task lets it ask for the phone once more.
- A task no longer repeats the same "waiting" report, and words sent while it stops reach the
  next turn.
- Settings › Use this phone explains how to keep your phone usable while you're away, without
  Ducter ever knowing your PIN.

**Your other agents**
- The partner knows which Space a message came in, so it can say so.

**On the phone**
- Try-it examples in Agent messaging use the whole row on small phones.

## 0.0.70 - 2026-11-17

<!-- whats-new
zh: 手机上的弹层不再溢出圆角，按钮更好点
en: Phone sheets stay inside their corners; easier taps
-->

**On the phone**
- Every sheet scrolls inside its rounded frame; nothing draws above its top edge any more.
- Copy, Undo and Forget have full-size tap targets; the Partner page's invitation link reads
  in full on a small phone; the own-number step sits in its column.
- The Nowledge Mem install step has a proper How, and says Ducter can't add it there by
  itself instead of "this computer".

## 0.0.69 - 2026-11-17

<!-- whats-new
zh: 和你的其他 agent 通信：只说真正能收到信的地方
en: Agent messaging says only where it can really receive
zh: 设置更安静：自己的号码收成一行，更新只说最新的
en: Calmer Settings: your own number rests as one row, updates say only the latest
-->

**Your other agents**
- Ducter's card in Nowledge Mem names only the Spaces it can read; a Space Mem won't let it
  read is noted with Mem's reason and tried again later, never worked around.
- The partner sends where an answer can come back, and says so when it can't.

**Settings**
- Calls from your own number rest as one row with Set up until you start.
- Updates and about says only the latest check, with one Check for updates.

## 0.0.68 - 2026-11-17

<!-- whats-new
zh: 借手机不用打开 App；锁屏会暂停，不再收回
en: Lend your phone without opening the app; a lock pauses instead of ending
zh: 和你的其他 agent 通信：一个开关，自己连上，每个 Space 都收
en: Talk with your other agents: one switch, connects by itself, every Space
-->

**Your phone**
- A Go starts the loan with Ducter closed or in the background. A locked phone starts when
  you unlock it, and the lock screen never shows the task. Locking during a loan pauses it;
  unlocking asks once before it goes on. Every screen says exactly what it waits for.

**Your other agents**
- Settings › Agent messaging: what passed between Ducter and your other agents, two example
  exchanges, and one switch. It connects by itself once Nowledge Mem is ready.
- Ducter reads its mailbox in every Space and answers where it was asked; a teammate's agent
  asks you once. Checks every minute, and within seconds after it writes.
- The partner reaches other agents only through Ducter's own tools; "check messages" works.

**Nowledge Mem**
- Its line in the first words; Update all updates it too; a save replaces its earlier self;
  Undo on what it noted; a closed Mem app is said, with a way to open it; saves wait while
  Mem is away.

**Settings**
- Passwords & cards (was Autofill); a payment card is 银行卡 in Chinese.
- Eighteen fixes from walking every pane as three different people; a browser on a laptop
  is This computer.

**Tasks**
- A steer's "seen" is matched by id, checked live on Claude Code, Codex and pi; the
  locator's list is called What happened in this task.

## 0.0.67 - 2026-11-17

<!-- whats-new
zh: 任务做事时也能插话，留着的话随时改
en: Talk to a task while it works; held words you can still change
zh: 读你别的 AI 的记录，先问你一句
en: Your other AIs' records are read only when you say so
-->

**Talking to a task**
- While a task works, Return steers: it sees your words at its next step, and the bubble says
  when it has. Option-Return holds them for after this round, as chips you can edit, send now
  or take back; they stay held across a restart and in every window.
- The locator lists the session's landmarks: what you said, each report, compactions and quiet
  stretches. Arrow through them and jump; time ranges read earlier first, with the day.

**Your other AI agents' records**
- The first words no longer read them unasked: one start, "Pick up what I've been doing", reads
  them when you tap it. Each suggestion shows how it knows, and a folder can be left out.
- Past tasks names the computer it reads and what it reads. One switch turns it all off and
  forgets what was read. Keys pasted into prompts never become titles.

**iMessage**
- Give your partner its own Apple ID, step by step, with a Check that says what Messages is
  signed in as. Settings says which Mac carries iMessage, so two Macs never both answer.

**Nowledge Bridge**
- One home answers your partner's messages from your other AIs; a second home says so and
  offers to take over instead of quietly reading the same mailbox.

**Site**
- ducter.ai says what Ducter does for you, with real screens; Get started asks where Ducter
  should live and offers a sentence your AI agent can follow to set it up.

## 0.0.66 - 2026-11-17

<!-- whats-new
zh: 手头的事更清爽；记忆页说的是它记得你什么
en: A calmer On hand; Memory says what it knows about you
zh: 上万条的长任务也顺滑；下载页一站全有
en: Huge sessions stay smooth; every download on one page
-->

**On hand and the task page**
- One short line from your partner, only the states there are, one card for every task; a quiet
  task offers Check now, Continue or Put down. The locator's mark is a soft pill.
- A task of tens of thousands of events opens fast and scrolls lightly: the locator maps the whole
  session, and only what's near the screen is kept.

**Memory and your other AI agents**
- Memory shows what it knows about you in your words, with where each thing came from; fix or
  forget it in place, and search it.
- Connected AI agents shows exactly what to say in your terminal, and tells you when the first
  hand-off arrives.

**Settings**
- Partner reads as one story: what it thinks with, who does the tasks, add another AI agent.
- Apps and services show their own marks; Done for you draws each kind of action.
- iMessage's Allow opens System Settings even when the home is on another computer.

**Reach and devices**
- A server on Tailscale alone onboards from the site and the deploy skill, with clear words for
  every Tailscale state.
- Foldables are known by their hardware; the iPhone Duo reads as a foldable.
- A task that needs your phone always gets its phone tools.

**Download**
- ducter.ai/download lists every way to get Ducter, your device first, with sizes and checksums.

## 0.0.65 - 2026-11-17

<!-- whats-new
zh: 手机上每个按钮都好点了；电脑名不带网络后缀
en: Easier to tap on the phone; computer names without network suffixes
zh: 今天做完了几件，到处都是同一个数
en: One count of what's done today, everywhere
-->

**Phone**
- Small links and buttons get a full 44 pt to tap without changing how they look; one card at a
  time over the composer; one way back from a device's card; routine names wrap instead of cutting.
- Sentences wrap as they used to; coins in a tile keep their size.

**Names and counts**
- A computer is named as you'd say it: "Mac", never "Mac.lan"; on a Mac, its own Computer Name.
  Names saved before are tidied once and the old one still finds its tasks.
- "Done today" means tasks that finished well today, the same number in the conversation, On hand,
  the menu bar and `ducter status`.

**Mac**
- The menu bar mark says its name and state to VoiceOver.
- On hand's done cards cheer after the page lands, so moving into On hand stays smooth.
- Permission prompts read in Chinese too.

## 0.0.64 - 2026-11-17

<!-- whats-new
zh: 设置里能贴密钥、管理记录，网页也能选深色
en: Paste a key in Settings; dark on the web too
zh: 真机实测后修好压缩和定期任务的用量
en: Fixes from a live run: Compact now and routine budgets
-->

**Settings**
- Paste an API key in Settings › Partner or on the home's card in Devices.
- Partner shows what your AI agents keep: turn reading their records on or off, and show again an
  agent you hid from Past tasks. "When a limit runs out" has its own switch.
- On the web, This phone has light, dark or follow the system.
- On the Mac, read aloud sits beside each reply when you hover it.

**Fixes from a live run on real agents**
- Compact now on a finished task keeps it finished: it no longer goes back to work and reports again.
- A task the partner opened twice leaves no extra worktree, branch or card behind.
- A routine run counts its tokens, so its per-run and monthly budgets now hold.
- A table's plain text no longer doubles a cell's own full stop.

## 0.0.63 - 2026-11-17

<!-- whats-new
zh: 按住说话，松开就是文字；也能读给你听
en: Hold to talk; let go and it's words. It can read aloud
zh: 菜单栏一眼看出有没有事要你定
en: The menu bar shows at a glance if anything needs you
-->

**Voice**
- Hold the microphone in the composer (or a key on the Mac) and speak; let go and the words wait in
  the box. Slide up to send at once, left to drop. It listens in the language you write in, on the
  device where your system can.
- Read aloud is in each reply's menu; it can also read replies to messages you spoke.

**At a glance**
- The menu bar mark stays quiet, looks down while work goes on, and gets a soft dot only when
  something needs you; its menu answers a decision right there.
- On Android, a task you follow or a live call can stay in your notifications while the app is open.

## 0.0.62 - 2026-11-17

<!-- whats-new
zh: 需要时回答里有表格、图表和可点的选项
en: Tables, charts and tap-to-answer choices when they help
zh: 记得你的事，会说是从哪儿想起的
en: When it remembers, it says where from
-->

**Rich answers**
- When you ask for a comparison, numbers over time or a list, your partner can answer with a small
  table, chart or checklist; when it asks you to pick, tap an answer. Chat apps and copies get
  plain lines.

**Nowledge Mem in the conversation**
- When something it remembered changed the answer, one quiet line says where from (what you said,
  or what Claude Code saved), with Forget one tap away.
- Monday's note can offer this week's memories to check, fix or forget.
- A task is told which of your other tools' memories may matter, and reads them itself.

## 0.0.61 - 2026-11-17

<!-- whats-new
zh: 用你写的语言回你；任务秒开，切换有方向
en: Replies in the language you write; tasks open at once
zh: 以前的会话、替你做过的事，都找得到
en: Find earlier sessions and everything done for you
-->

**Any language**
- Your partner replies in the language you write in, Korean, Japanese, Spanish or any other, and
  keeps it when you send "OK" or a line of code. Replies in can be set to any language.

**Faster, with a sense of place**
- An opened task shows its newest turns at once and fills in the rest as you scroll up.
- Moving between the conversation, On hand and a task now has a direction: the card you tap grows
  into the task and goes back into its place. Swipe from the edge to go back on a phone.

**Finding things again**
- Past tasks: search by what it did or what you said, star, tag and pick a picture, then carry on.
  Sessions you ran in Claude Code, Codex or pi on this computer appear there too.
- Ongoing work can be paused until a time, resumed, run now or moved.
- Done for you: every message sent, payment, call and change made on your behalf, day by day.

**Steadier**
- A usage limit no longer ends a task: it waits for the reset and carries on, or goes to another
  agent now.
- A task shows how full its context is, and Compact now works on every agent.
- Devices say how each one is connected; a home keeps its addresses and devices pick the best one.

**Dark and WeChat**
- The Mac app follows the system's light and dark, in a warm dark Pebble; or pick one in Look and
  sound.
- WeChat joins Chat apps through WeChat's own ClawBot: scan once with your WeChat; Ducter never
  signs in to your account. It can answer within a day of your last message.

**First hour and Settings**
- Your partner's first words offer to carry on with your own recent work; a pasted API key is
  enough to start.
- Every Settings page was reworked: one column, quiet destructive actions that ask first, and a
  line from your partner when you change something. Memory shows what it knows and where.
- Pictures and files: a grid for many pictures, file cards with a look inside, a viewer that grows
  from the picture.

## 0.0.60 - 2026-11-16

<!-- whats-new
zh: 等待会说几点回来，一圈圈记着看了几次
en: A wait says when it's back and counts its looks
zh: 打电话：你来打，它先写好要说的
en: Calls: you dial, it writes what to say first
-->

**Waiting**
- A task waiting on its own says when it comes back ("22:17 回来"), with a ring that fills until its
  next look and one pebble per look. 现在就去看一次 / Check now and 不用再去看了 / Stop checking say
  what they do. When the wait is over, the ring closes with a tick.

**Calls with your own number**
- A server is never asked to hold your phone. You call, your partner prepares: the call sheet, and
  one tap on your phone (or from the Mac) dials. Live AI calls on your number need the phone beside a
  computer and are coming later.

**Use this phone**
- When Android asks to allow recording, the Mac and the phone both say it's your turn, with the time
  left and Skip recording.
- The task hears when the phone is back with you; the screen stays on while it's lent, and a screen
  timeout no longer ends the loan.

## 0.0.59 - 2026-11-16

<!-- whats-new
zh: 更安静：顶栏一个字号，任务只说真实状态
en: Calmer: one size in the header; tasks say only what's true
zh: 在 Slack、Telegram、iMessage 里也能找它
en: Reach your partner from Slack, Telegram and iMessage
-->

**A calmer app**
- Every header uses one type size; the places are three drawn marks, where you are is the raised one.
- Lists show the chosen item as a raised card, no side bars. On hand is one quiet column.
- The counts under your partner's name open On hand; its face and name open its page.

**An opened task**
- The end line says what is true: what it's doing in a turn, or what it waits for and when it looks
  again. A wake is a thin line, and Ducter's own notes to the agent no longer look like your words.
- Scrolling up works on the first move; long tasks scroll smoothly. A thin rail on the right lists
  what was said and jumps there.

**Chat apps**
- Telegram and Slack: your own bot, the same conversation; reversible decisions as buttons.
- iMessage through the Mac app, from the partner's own Apple ID.

**Projects and Git**
- Add a folder on any computer: a new one, one already there, or a clone. Git is optional.
- Sign in to GitHub on your server from the app with a one-time code.

**Also**
- The attach button is a paperclip: any file, not only pictures.
- "Connected AI agents" replaces "your other AI"; agents are named by what they are.
- Settings pages on the phone line up on one grid.
- Your partner answers you before it offers anything of its own.
- On your phone, the pill says it's waiting when the agent sits still.

## 0.0.58 - 2026-11-16

<!-- whats-new
zh: 打开的任务更安静：一串步骤合成一行，出错说人话
en: An opened task reads calm: steps fold to a line, errors in words
zh: 服务器可以只在 Tailscale 里，不用公网和域名
en: A server can live in Tailscale alone, no domain needed
-->

**An opened task**
- One centered reading column; the agent's words at a calmer size, Chinese and English spaced.
- Each run of steps is one line in words ("看了 9 个文件，跑了 2 条命令", "用了 GitHub 14 次"),
  opening to the list. A failure says what went wrong ("GitHub 找不到这个文件（404）"); subagents,
  thinking and the plan each get their own line. A finished turn folds under how long it worked.
- What it is doing now is one line at the end with its clock. Stop sits beside Send; 取消任务 moved
  to the ⋯ menu.
- Sending while it works reaches it at its next step; 做完再说 (Option-Return on the Mac) waits until it's done.
- Its own background work (a long command, a background subagent) keeps it working: no nudges, and
  the session isn't closed under it. A task can also wait for a time ("look again in 45 minutes").

**Servers**
- `ducter tailscale`: reach a server inside your tailnet with HTTPS, no public ports or domain.
  `ducter pair` suggests it when the server is already in a tailnet.

**Everywhere**
- 设备 · 手头的事 · 设置 are one control in the header; where you are is the raised one.

## 0.0.57 - 2026-11-16

<!-- whats-new
zh: 手头的事像指挥台：按项目看，一眼知道谁在等你、谁卡住了
en: On hand is a conductor: by project, what needs you at a glance
zh: 每一页顶栏都一样，设置和更新随手可点；iPad 和折叠屏有了自己的样子
en: One header everywhere, Settings in reach; iPad and foldables drawn
-->

**On hand**
- Projects appear by themselves (from each task's repo or folder) in a column on the left; tap one
  to see only its work. Nothing to set up or manage.
- A strip of four counts on top (等你 · 在做 · 在等 · 今天做完) filters the board.
- Every task says what is happening now in plain words; a wait says what it waits for and when it
  looks again. Waits quiet for a day and results you've seen fold away by themselves.
- An empty "needs you" no longer takes the top; one calm sentence does.

**Everywhere**
- Every page has the same header: where you are on the left; the page's own action, then
  设备 · 手头的事 · 设置 on the right. 更新 appears when something can be updated.
- The app opens in your language and with your partner's name from the first frame.

**Devices**
- An iPad shows as a tablet and a Pixel Fold (and other foldables) as a foldable, in the list, on
  the islands and on their cards.

## 0.0.56 - 2026-11-16

<!-- whats-new
zh: 继续之前的手机任务时，它又能用你的手机了
en: A phone task you pick up again can use your phone again
zh: 点了卡片上的按钮，Ducter 也用中文回你
en: After you tap a card, Ducter answers in your language
-->

**Phones**
- A task that works on a phone and is picked up again after it finished now gets its phone tools
  back at once (before, it could start a turn without them and say it was blocked).

**Conversation**
- Tapping a button on a card about another agent's request no longer gets an answer in that
  agent's language.

## 0.0.55 - 2026-11-16

<!-- whats-new
zh: 现在可以把任何文件发给 Ducter，不只是图片
en: Send Ducter any file, not just pictures
zh: 手头的事里，指到的任务是圆润的一块
en: On hand: the row under the pointer is a rounded tile
-->

**Files**
- Paste, drop or tap 添加图片或文件 / Add images or files: PDFs, logs, Markdown, spreadsheets, code,
  zips, anything up to 50 MB each. A file shows as a card in your message and opens inside Ducter.
- Ducter and its tasks read what you sent: a short text file comes along whole, a longer one or a
  PDF they open themselves. On a worker the file goes along with the task.
- A file of a kind Ducter can't show is kept as it is and never run; you can save a copy.

**On hand (Mac)**
- The row under the pointer, or the one you moved to with the keys, is a rounded tile inside its
  card, with a rounded marker.

## 0.0.54 - 2026-11-16

<!-- whats-new
zh: 回过的提醒不再让 Ducter 变安静
en: Replying to a heads-up no longer makes Ducter quieter
zh: 早上那条变好了，选过「只说急的」的会再问你一次
en: The morning note got better; if you chose "only urgent", it asks once more
-->

**Heads-ups**
- Replying to something Ducter noticed (or answering it with a message) now counts as engaging, not
  as "not now", so that kind no longer goes quiet. What it had learned is relearned once from your
  own Go and Not now.
- If you chose 只说急的 / Only urgent before the morning note could see trips, maintenance and
  billing, Ducter offers the morning note back once, the next time you write.

**Your other AI agents**
- A request from one of your agents that Nowledge Mem doesn't name reads 你的另一个 AI / your other
  AI agent.

## 0.0.53 - 2026-11-14

<!-- whats-new
zh: 借手机时 Ducter 在后台也不断，还能自己录屏
en: A lent phone stays lent in the background; Ducter records it
zh: 记忆有了自己的一页；回复按钮重新做了
en: Memory gets its own page; the reply button is redrawn
-->

**Lending your phone**
- While lent, the Android app keeps its own link to your home, so the loan holds with Ducter in the
  background; when it drops, Ducter says why (network, app closed) and says "back" only once it answers.
- Ducter can record the phone's screen itself: Android asks once per recording, the video (no
  sound) comes to your home and plays in the conversation. Locking or Stop keeps what was recorded.
- Opening an app is checked: it says opened only when that app is in front.
- Update the Android app for this.

**Memory**
- 记忆 / Memory has its own page in Settings: the partner shows what it remembers, grouped by day,
  each with 忘掉 / Forget, and Nowledge Mem's card shows where it runs, its version and any update.
- 你的其他 AI / Your other AI agents has its own page once Nowledge Mem is ready.

**Reply**
- The reply button is a small clay pebble with Ducter's own drawn mark, beside the message and never
  on it; it says 回复 when you point at it. On a phone, swipe a message to reply.

## 0.0.52 - 2026-11-14

<!-- whats-new
zh: 往上翻时有新消息会提示，一点回到最新；长按就能拷贝
en: New messages show while you scroll up; long-press to copy
zh: 借手机更稳：锁屏就还给你，失联会说清楚
en: Lending your phone: locking takes it back, silence is explained
-->

**The conversation**
- Reading back while the partner writes: a pebble over the composer counts the new messages and
  brings you to the first one; a 新消息 line marks where they start; ⌘↓ on the Mac.
- It stays at the end while you're there, through pictures loading, cards growing and the keyboard.
- Long-press (right-click on the Mac) a message for its time, Reply, Copy, Copy link and Select text;
  each code block has its own Copy. Copy works on a home reached over plain http too.
- A half-written message survives the app closing.

**Lending your phone**
- Locking the phone, Stop, or Android's switch going off ends the loan on the phone and in Ducter at
  once, and it never comes back by itself; a phone that stops answering is said plainly within
  seconds, with what to do.
- One ask per loan; your "Done" is checked; Wi-Fi, Bluetooth and similar switches wait for your Go;
  a task keeps the phone it started on. Update the Android app for this.

## 0.0.51 - 2026-11-13

<!-- whats-new
zh: Fold 展开又是左右两栏：对话一边，手头的事一边
en: An unfolded Fold is a book again: conversation beside On hand
zh: 安卓每小时检查一次新版本
en: The Android app checks for its own update every hour
-->

**Android**
- On a foldable, unfolding from the cover screen shows the book again (the conversation on one side
  of the fold, On hand or the task on the other). The fold was read only while the page still had the
  cover screen's width; it is now read again as the page grows. Update the Android app to get this.
- On hand at the whole screen on a book stays beside the conversation instead of across the fold.
- The app checks for its own update at most every hour (it was every 6 hours).

## 0.0.50 - 2026-11-13

<!-- whats-new
zh: 说"我的手机"就用你的手机，不会换成模拟器
en: "My phone" means your phone, never Ducter's emulator
zh: 任务看手机时第一句就写明是哪台
en: A task's first look says which phone it holds
-->

**Which phone**
- The partner tells your own phone (your apps, accounts, messages) from Ducter's phone (a clean
  phone for trying an app). Work on your own apps uses yours, or asks you to turn 用这台手机 on
  there; it never moves to Ducter's emulator by itself.
- A task's first look at a phone starts by saying which phone it is.

## 0.0.49 - 2026-11-13

<!-- whats-new
zh: 安卓开关开着的手机，连上就能被任务借用
en: A phone with its Android switch on is ready to lend at once
zh: 不再把你的手机活交给 Ducter 的模拟器
en: Work on your own phone no longer lands on Ducter's emulator
-->

**用这台手机 / Use this phone**
- A phone whose Android switch for Ducter is already on is added as soon as its app connects, however
  the switch got on. Before, it was added only if the switch turned on while the guide was open, so
  a phone set up in an earlier version stayed unadded and phone work went to Ducter's own phone.
- Taking it off on its card is remembered; a switch still on doesn't add it back.

## 0.0.48 - 2026-11-13

<!-- whats-new
zh: 默认就会主动：每天早上把值得说的放一条里
en: Proactive by default: one morning note with what matters
zh: 和你其他 AI 的互通在真实环境跑通了
en: Talking with your other AI agents now works against real Mem
-->

**Proactive by default**
- A home that never chose how often to hear from the partner is on 每天最多 3 件 / Up to 3 a day:
  one morning note with what is worth saying, and urgent things at once.
- 不再需要 under the morning note now means 只说急的 / Only urgent, never off. If that happened
  before the partner learned trips, maintenance and billing, it asks once whether to bring the
  morning note back.

**Your other AI agents (Nowledge Bridge)**
- Checked against real Nowledge Mem: requests from your own agents reach you, questions go to the
  agent that wrote to you lately, follow-through stays quiet once they've answered, and a send whose
  outcome is unknown is never sent again as a new message.

## 0.0.47 - 2026-11-13

<!-- whats-new
zh: 主动告诉你航班、维护、扣费，旧消息有变会更正
en: It tells you flights, maintenance, billing, and corrects itself
zh: 手头的事三栏并排；PDF、搜索都在 Ducter 里看
en: On hand sits beside a task; PDFs and find open in Ducter
-->

**The partner notices more, on its own**
- Trips coming up (flight time, when to be at the airport), maintenance on services you run, failing
  jobs, billing changes and shutdowns now reach the partner; it says them in time, joins them with
  your plans ("both before your 19:40 flight"), and corrects itself when something it said changed.
  Asked "anything for me?", it checks everything, calendar included, and answers in a few lines.
- Morning notes follow your own time zone.

**On hand beside the opened task**
- On the Mac and on wide screens (iPad, an open Fold), opening a task keeps On hand beside it, with
  the workbench on the right when there is room; ⌘⇧] / ⌘⇧[ walk the tasks. Each row shows one face
  for where it stands; a task that finished while you weren't looking shows its done face.

**Files, phones and routines**
- PDFs show their pages inside Ducter; ⌘F finds in a long file; file links expire after about a day.
- Phone work never asks for adb: if your Android phone is connected, one tap turns on 用这台手机
  there. On Android, the setup asks for restricted settings first, the connecting screen fits an
  open Fold, and a lent phone shows a notification with 停下.
- A phone that is asleep stays asleep until a task or 叫醒 wakes it; reconnects keep the last picture.
- Routines know when they run late, retry once safely, wait out a signed-out account, catch up once,
  and can watch for a change without spending anything until something changes.
- Tasks keep their harness's own tools; a few that compete with Ducter are left out.

## 0.0.46 - 2026-11-13

<!-- whats-new
zh: 用浏览器的任务也有完整的工具了：改文件、搜网页都行
en: Browser tasks keep their full tools: edit files, search the web
zh: 任务始终用原装 harness 的 prompt，Ducter 只附加说明
en: Tasks always run on their harness's own prompt, plus a brief
-->

**Browser tasks keep their tools**
- A task that uses a browser now keeps Claude Code's own tools (edit, search, fetch, skills and
  the rest), like any other task. Only starting its own sub-agents stays off there, because a
  sub-agent wouldn't follow the browser's rules (ask before sending, treat pages as untrusted).
- Your own Claude setup still stays out of a browser task, so it has no way to your own Chrome.
- Every task runs on its harness's own prompt; Ducter only adds a short brief on top.

## 0.0.45 - 2026-11-13

<!-- whats-new
zh: 任务做出的文件，点开就在 Ducter 里看
en: A file a task made now opens right inside Ducter
zh: 报告排好版，表格和代码都清楚，存一份留在本机
en: Reports laid out, tables and code clear; Save a copy keeps one
-->

**Files open inside Ducter**
- Tap a file a task made and it opens in Ducter, growing out of its card: a Markdown report laid
  out as a document, a CSV as a table, code and logs with colours and line numbers. 看原文 / Show
  source switches to the raw text.
- 存一份 / Save a copy keeps the whole file on this device (Downloads on the Mac, the share sheet
  on a phone). Open no longer sends you to your home's address in a browser, so a file's link no
  longer lands in your browser history.
- Kinds Ducter can't show yet (PDF, Office, zip) say so, with Save a copy; on the Mac also Open on
  this Mac. Tasks can now show code and text files (.ts, .go, .sh, .log, …), never .env.

## 0.0.44 - 2026-11-13

<!-- whats-new
zh: 用这台手机：任务能借你的安卓手机用一会儿，先问你
en: Use this phone: a task can borrow your Android phone, asking first
zh: 借出时顶上一直显示，发送付款等你点 Go，随时停下
en: While lent, a pill shows it; sends and payments wait for your Go
-->

**用这台手机 / Use this phone** (Android)
- On your Android phone's own card, add 用这台手机. A short guide shows each tap in Android's own
  settings (three steps on a phone where the app was installed from its file), ticks each one off
  by itself and comes back to Ducter.
- A task that needs a phone asks to borrow yours, every time, with no default. While it holds it,
  a pill at the top says so with what it is doing and Stop; each tap shows as a soft ring.
- Sends, payments and deletes wait for your Go; banking, wallet, password and authenticator apps
  are out of reach, and password fields are never read. iPhones can't do this: iOS doesn't let one
  app use others, so the iPhone card says so plainly.

## 0.0.43 - 2026-11-13

<!-- whats-new
zh: 家里那台卡片会指向能用手机、用电脑的那台 Mac
en: Your home's card now points to the Mac that can use a phone or apps
zh: 没有屏幕的服务器不再显示"用电脑·以后会有"
en: A server with no screen no longer promises Use the computer later
-->

**Devices**
- When Ducter lives on a server and a Mac does tasks for it, the home's card shows 用手机 and
  用电脑 as "on {Mac}" instead of "coming later"; tap one to open that Mac's card.
- A Linux server with no screen no longer shows 用电脑 / Use the computer as coming later.

## 0.0.42 - 2026-11-13

<!-- whats-new
zh: 可以回复某一条消息了：右滑或长按，引用会压进你的话里
en: Reply to one message: swipe or long-press, and it's pressed into yours
zh: 回复任务的结果就接着那件事做，几件事可以同时回
en: Reply to a task's result to carry it on; reply to several at once
-->

**Reply to one message** (#3)
- Swipe right on a message on the phone, long-press it, or use the reply button beside it on a
  wide screen. The message you're answering sits pressed into your reply, in its own colour; tap
  it to find the original.
- Reply to a task's result and that task carries on; reply to a find or a question and it's about
  that one. Replies to several messages at once each stay with their own.
- On a wide screen, select part of the partner's words and reply to just that part.

## 0.0.41 - 2026-11-12

<!-- whats-new
zh: 替家里做事的 Mac 也能装上 Ducter 自己的手机
en: A Mac that works for your home can now have Ducter's own phone
zh: 用电脑：任务能在你的 Mac 应用里做事，要紧的先问你
en: Use the computer: tasks work in your Mac's apps, asking first when it counts
-->

**用手机 / Use a phone**
- A Mac that does tasks for a home elsewhere (a server, say) can now add Ducter's own phone on its
  card. Tasks that need a phone run there; the home drives it through a fixed set of phone actions.

**用电脑 / Use the computer**
- Turn it on on a Mac's card and tasks can work in that Mac's apps (Keynote, Mail, Finder…). It
  shows plainly which two macOS switches it needs and opens the guide for them on that Mac.
- Anything that sends, pays or deletes waits for your Go; password managers, banks, System
  Settings and Ducter itself are out of reach; while a task uses an app you see it, with Stop.

## 0.0.40 - 2026-11-12

<!-- whats-new
zh: 任务缺密钥时会给你一张卡，填一次就接着做
en: A task that needs a key asks you with a card, then carries on
zh: 密钥存在家里那台电脑上，对话和记录里都看不到
en: Keys stay on your home computer, never in the chat or the record
-->

**Keys a task asks for**
- A task that needs a key (a deploy key, an API key) asks you for it with a card, like a decision:
  type it once, keep it or use it just this once, and the task carries on, even if it had already
  stopped and waited for you. Your answer never goes through the chat.
- Keys are kept encrypted on the computer Ducter lives on, under Settings › Autofill › Keys, with
  where each was used. 让任务向我要密钥 / Let tasks ask me for keys turns the cards off.
- A task that prints a key on purpose could still see it; Ducter keeps it out of the conversation,
  the record and its own reads, and lists every use. Tasks on another computer can't get keys yet.

**Fixes**
- `ducter doctor` no longer says Nowledge Mem is unreachable when a local nmem answers "ok" (#2).

## 0.0.39 - 2026-11-12

<!-- whats-new
zh: 第一次看一眼，会挑出最近两周真正要你管的事
en: Its first look picks what needs you from the last two weeks
zh: 有人追问或等了三天，只说急的也会告诉你
en: Only urgent now tells you when someone asked again or waited days
-->

**Proactive**
- The first look reads the last three days in full and two weeks of mail that may hold a booking,
  a bill or a promise, and says at most three things that need you, not only who is waiting.
- Only urgent now counts what waiting costs: someone who asked you again, or has waited three
  working days, and a promise due today.
- All-day calendar events with a place (a hotel stay, a trip) are read as bookings, so a flight
  that lands the night before a stay can be caught.
- If it reads plenty of mail closely for a day and keeps nothing, 今天看了什么 / What it looked at
  today says something may be wrong, instead of staying silent.

**Names**
- Shorter Chinese names: 从外面连 (was 在哪儿都能用), 连上手机或电脑, 发现了就说, 要不要先问,
  用什么想, and 和 instead of 与 in section names.

## 0.0.38 - 2026-11-12

<!-- whats-new
zh: 主动留意终于看得到 Slack 里找你的消息了
en: Watching now sees Slack messages addressed to you
zh: 开机后邮件回看会等账号就绪，不再空跑
en: The mail look back waits for your accounts after a start
-->

**Proactive**
- Slack mentions and DMs reach the watcher: Slack's search answers had no mention or DM flag, so
  every one was dropped; and the time window now goes the way Slack's search takes it.
- Right after Ducter starts, the 60-day look back could run before your accounts had answered,
  read nothing and call itself done. It now waits for them, and a home where it read nothing looks
  back once more, quietly.
- 今天看了什么 / What it looked at today counts each mail once, not again on every look, and a
  calendar's events once a day.
- Quiet hours turned off no longer hold finds for the morning.

## 0.0.37 - 2026-11-12

<!-- whats-new
zh: 家里的 Mac 也能在外面用，挂在你自己的域名上
en: Reach a Mac at home from anywhere, on your own domain
zh: 一个任务帮你接好 Cloudflare，每步都先问你
en: A task sets up Cloudflare for you, asking before each step
-->

**From anywhere**
- A computer without a public address, like a Mac at home, can now be reached from anywhere at an
  address on your own domain, through your own free Cloudflare account.
- On its card, **让 Ducter 帮我设好 / Set it up for me** starts one task: sign in to Cloudflare
  (a link to open on your phone when the computer has no screen), pick the name, tap Go, and it
  checks the address answers before your devices use it. The steps tick off on the card.
- Already made a tunnel in Cloudflare's dashboard? `ducter anywhere on --token … --hostname …`.
  Only devices you've connected can come in; nothing goes through Ducter's own servers.

## 0.0.36 - 2026-11-12

<!-- whats-new
zh: 回忆会连它自己那块记忆一起找，不再漏掉
en: Recall now searches its own memory space too, so nothing is missed
zh: Nowledge Mem 按官方方式装和更新，一键换过去
en: Nowledge Mem installs and updates the official way, with a one-tap move
-->

**Memory**
- Recall searches where your memories are saved and Ducter's own memory space together, and uses
  whichever answers if one doesn't.
- Turning memory off says what stays: everything already noted is still in Nowledge Mem.

**Nowledge Mem on your computers**
- Ducter installs Nowledge Mem the way Mem recommends, never asking for a password. A copy that was
  installed another way can be moved over in one tap; your sign-in stays, and if the move fails the
  old copy is put back.
- Tasks find the same Nowledge Mem Ducter uses, and Mem's own "update available" now shows.

## 0.0.35 - 2026-11-12

<!-- whats-new
zh: 读信能看到日期和标题了，主动提醒真正开始工作
en: Mail is read with its date and subject, so heads-ups actually work
zh: 没读成的信会重试，不会被当成看过
en: Mail it couldn't read is retried, never counted as seen
-->

**Heads-ups**
- Mail through OOMOL is now read with its sender, subject, labels and date. Before, it arrived as
  a thread id and a snippet, so nothing could be kept, noted or dated.
- Mail counts as seen only once it was really read; a failed read waits and is retried, across
  restarts too. A look back from before this runs once more by itself.
- The 60-day look back searches in several short queries, and each look back logs one line of
  what it read, kept and noted.

## 0.0.34 - 2026-11-12

<!-- whats-new
zh: 今天看了什么，分组更清楚，问题一眼看到
en: What it looked at today reads in clear groups, problems shown up front
zh: Mac 上一打开通知就能看到读信出了问题
en: On the Mac, a reading problem shows as soon as Notifications opens
-->

**What it looked at today**
- The counts read in four groups: what it saw, what it read closely and told you, what it held
  back and why, and what it's doing now.
- A problem reading your mail shows without opening the list, on the Mac too, and the counts
  refresh when the home comes back after a restart.

## 0.0.33 - 2026-11-12

<!-- whats-new
zh: 主动提醒修好了，还能看今天看了什么、为什么没说
en: Heads-ups work again, and you can see what it looked at today
zh: 全部更新不会再被重启打断而卡住
en: Update all no longer stalls when a computer restarts mid-way
-->

**Heads-ups**
- Reading your mail and calendar for heads-ups now uses the AI your partner actually thinks with.
  A home without Claude Code had silently skipped every look.
- If it can't read for a while, it tells you once, in plain words. Choosing how it tells you in
  Settings now runs the first look back (the last 3 days, 60 days of bookings and payments, a month
  of calendar).
- New: a booking whose date differs between your calendar and its confirmation mail. Before a
  meeting now counts as urgent too. Calendars are read two weeks ahead.
- **今天看了什么 / What it looked at today**, under the switch in Settings › Notifications: counts
  of what it read and kept, and why anything was held back.

**Update all**
- A computer's own Ducter update and its AI agents' updates no longer cut each other off. A step
  interrupted by a restart is judged again by what runs now, retried once, and the row says what
  it waits for.

## 0.0.32 - 2026-11-12

<!-- whats-new
zh: 在 Ducter 里就能装上、更新 Nowledge Mem
en: Install and update Nowledge Mem from inside Ducter
zh: 连接你其他 AI 时的报错都说人话了
en: Connecting your other AI agents explains every error plainly
-->

**Your other AI agents**
- Settings › Partner › Your other AI agents walks a computer without Nowledge Mem, or with an old
  one, through **Install**, **Update** and **Sign in** (a one-time link from Mem's web app), then
  **Connect**. It uses Mem's official `nmem-cli` package through uv, pipx or pip; no restart.
- Every answer Mem's Bridge can give now reads as one plain line. When Mem's side isn't open yet,
  it says so, and that it isn't anything on your side.

## 0.0.31 - 2026-11-12

<!-- whats-new
zh: 一键全部更新：Ducter 和各台电脑上的 AI 按顺序更新
en: Update all in one tap: Ducter and every computer's AI agents, in order
zh: 正在做的事不会被打断，失败的那一项会自己换回去
en: Work in progress is never cut off; a failed step rolls itself back
-->

**Update all**
- When anything has an update, Settings › Your devices (on the Mac, Updates and about) shows one
  card with what will change, from which version to which, and one button: **全部更新 / Update all**.
- Ducter puts it in order: the home first, then the other computers, then each computer's AI
  agents, then this app last. An agent a task is using waits until that task pauses.
- Each step that fails is put back as it was, and the rest carry on unless they depend on it. The
  plan survives the home's own restart.
- **自动更新 / Update automatically** runs the same plan at night when nothing is working (off by
  default). On the command line: `ducter update --all`.

## 0.0.30 - 2026-11-12

<!-- whats-new
zh: 通过 OOMOL 连的日历也能读了，日程卡正常显示
en: Calendars connected through OOMOL read again, with the day card
zh: 读不到日历时直接告诉你，不再瞎猜
en: When a calendar can't be read, it says so instead of guessing
-->

**Calendars through OOMOL**
- With accounts hosted by OOMOL, Ducter asked the Gmail app for calendar reads, so every read was
  refused. It now asks each account's calendar app, and the day card and change card show.
- If a calendar can't be read, Ducter says so in one line and offers no guessed free time; calendar
  changes only go through the calendar's own card.

**Heads-ups**
- Watching chat no longer retries an action OOMOL doesn't have every ten minutes.

## 0.0.29 - 2026-11-12

<!-- whats-new
zh: 能看你的日历了，两个账号合成一天
en: Ducter reads your calendars, every account merged into one day
zh: 加日程、改时间、回邀请，点了 Go 才改
en: Add, move or answer events; nothing changes until you tap Go
-->

**Calendars**
- With Google Calendar connected in oo, Ducter reads every account's calendars as one day in your
  time zone. Ask "我今天怎么安排" or "what's tomorrow" and a day card answers: times, each
  calendar's colour, what clashes, what you haven't answered.
- It finds free time across both accounts, and can add, move, cancel or answer an event. Each
  change waits on a card showing which calendar, the time on both sides, and who gets an email.
- Settings › Accounts lists the calendars it reads, each with a switch. If only Gmail is
  connected, it points you to adding Google Calendar in oo.
- The morning greeting mentions what's still on today, and two meetings at the same time get
  flagged.

**Releases**
- A release no longer creates or revokes an Apple certificate, so no more emails about one.

## 0.0.28 - 2026-11-12

<!-- whats-new
zh: 打开任务就能看手机和 iOS 模拟器的实时画面
en: An opened task shows Ducter's phone and your iOS Simulator live
zh: 任务顶部一眼看到分支、改动和开 PR
en: The task's top shows its branch, changes and PR at a glance
-->

**The workbench's Phone page**
- When a task uses Ducter's phone, the phone is live in the task's workbench under **手机 / Phone**.
- For iOS work on a Mac, a booted iOS Simulator shows there too, with home, dark or light, text
  size, open a link, and a screenshot that drops into the message box. Tapping is done in Simulator
  itself for now.

**Working copy**
- The branch name at the task's top opens the computer, folder, branch and its base, the changes
  against the base, Open draft PR or Merge, and who has worked on it.

**Site**
- The launch film plays on every browser again, in a new cut with the workbench, pictures, Ducter's
  phone and calls.

## 0.0.27 - 2026-11-12

<!-- whats-new
zh: 可以用你自己的手机和号码打电话了，全球都能打
en: Calls can go out from your own phone and number, to anywhere your SIM can call
zh: 工作台、手头的事和手机的中文说法更自然
en: Plainer Chinese in the workbench, On hand and Ducter's phone
-->

**Calls from your own number**
- Plug your Android phone into the computer Ducter lives on, with a small headset cable bridge
  (about US$15 of parts; the card lists them), add a live-voice key, and make a test call. Then a
  call can go out from your own number and SIM, wherever it can call, under the same rules as
  every call: your OK first, it says it's an AI first, never emergency numbers, at most 10 a day.
- Ask for it ("用我的号码打"), or turn on **每通电话都用我的号码**; Tuwa stays the line otherwise. The
  card shows which number calls and what the voice costs. Ducter only dials, hangs up, reads the
  call's state and presses keypad digits on your phone; nothing is recorded.

**Words**
- The workbench, On hand and Ducter's phone read like the rest of Ducter: **保存 / 取消 / 还原**,
  **点击 / 暂不点击**, **打开手机**, **安装**, and more.

## 0.0.26 - 2026-11-12

<!-- whats-new
zh: Ducter 有了自己的安卓手机：装 app、登录，让它替你在手机上办事
en: Ducter has its own Android phone: add apps, sign in, and let it do things there
zh: 手头的事改成一个清单，每行都写着它此刻在做什么
en: On hand is one list, and every row says what each task is doing right now
-->

**Ducter's phone** (a Mac with Apple silicon)
- On your Mac's card in **Devices**, **+ 用手机 / Use a phone** adds an Android phone that lives
  inside Ducter (about 2.3 GB to download, about 10 GB once used; Google's licenses are shown first).
  It starts when a task or you need it and sleeps after five idle minutes.
- Open it to install apps from Google Play and sign in yourself; the task can't see while you do.
  Tasks then work in those apps. Sending, paying, posting, deleting, installing, calling or signing
  out waits for your OK on a card first; banking, wallet and password apps stay out of its reach.

**On hand**
- One list on every screen: what needs you on top, answered in place; every other task a row that
  says what it's on right now, with its changes, draft PR or merge, and time.
- Find (from 10 tasks), **By project**, keys (j/k, Enter, /), **⌘O** to jump to any task, actions on
  hover, several at once on a wide screen, and beside a task opened full screen the list stays as a
  rail.

## 0.0.25 - 2026-11-12

<!-- whats-new
zh: 任务右侧多了工作台：改动、文件、预览、浏览器，按需打开
en: A workbench beside each task: changes, files, live preview, browser
zh: 中文文案全面重写，按钮说法更自然
en: Clearer Chinese throughout, and no emoji-like marks anywhere
-->

**The workbench**
- Open it beside a task (⌥⌘B, or the button in the task's header): **Changes** with a diff and
  undo per file, **Files** with the tree, highlighted code and editing (the agent is told what you
  changed), **Preview** of the page the task serves (through your Ducter, never public),
  **Browser** with Ducter's browser live, and **Results**. Pages appear only when they have
  something. On the phone it's a full-screen sheet you swipe through.

**Words and looks**
- Every Chinese string was rewritten to read like native product copy: **取消任务**, **继续**,
  **立即拨打**, **暂不拨打**, **定时 / 定期 / 等条件满足**, **全部还原 / 保留改动**, and many more.
- Nothing on any screen is drawn with an emoji or a symbol the phone can't draw as text; a check
  keeps it that way. Agent marks are shown only where they're big enough to read; elsewhere the
  name. Codex's mark has a light version for the dark theme. Updates are said in words, and every
  "more" arrow is the same drawn chevron.

**Calls**
- A number no line can call (a country Tuwa doesn't reach) gets a **call sheet**: what to say first,
  what to ask and not to share, what to note down, with **Call it yourself**; afterwards your partner
  asks how it went.

## 0.0.24 - 2026-11-12

<!-- whats-new
zh: 在文件夹里做事的 Codex 任务又能交回结果了
en: Codex tasks working in a folder can report back again
zh: 停下没交回结果的任务会等你，不再一直显示在做
en: A task that stops without reporting waits for you, not "Working" for hours
-->

**Fixes**
- A task on Codex that works in a folder can report back again: everything it tried to tell your
  partner was refused, so it ran on without a word.
- A task that stops without reporting, even after a nudge, now waits for you instead of reading
  **Working** for hours.

## 0.0.23 - 2026-11-11

<!-- whats-new
zh: 任务页像编程助手一样一步一行：命令、改动、出错都看得见
en: A task reads like a coding agent: every command, edit and error, one line each
zh: 按两下 Esc 暂停，排队的话看得出来，长任务也顺滑
en: Esc twice pauses; queued messages show as queued; long tasks stay smooth
-->

**The opened task, like a coding agent**
- Every step is its own line: what the agent said it was doing, the command, an edit's +n −n.
  Looking at files folds into one line ("Read 3 files, 2 searches").
- Edits show their diff inline, and a failed step shows the line that names the error, where it
  happened. A command's output opens in place, first 12 lines and the rest on request.
- At the bottom, over the box: **Working**, the clock, the latest step and **Pause** while it
  works; **Over to you** when it waits for you. Esc twice pauses.
- What you send while it's busy shows as queued until it reads it. Scroll up and **Jump to latest**
  takes you back; very long tasks show older steps on request.

## 0.0.22 - 2026-11-11

<!-- whats-new
zh: 手机和 iPad 一打开就是上次的对话，不再闪空白
en: The phone and iPad apps open on your conversation at once, no blank screen
zh: iPad 上第二栏全屏立刻切换
en: Full screen on the iPad's second column happens at once
-->

**Opening fast**
- The apps open on your last conversation and On hand straight away and catch up with your Ducter
  in the background; they never show an empty screen while connecting.
- Full screen on the second column (iPad, wide windows) takes effect at once instead of after
  about four seconds.
- The apps keep the page's code until your Ducter has a newer one, so opening doesn't wait on the
  network.

## 0.0.21 - 2026-11-11

<!-- whats-new
zh: 你说「现在打」就现在打，电话结果按实际情况说
en: Calls go now when you say now, and say what really happened
zh: 任务页的说法更自然，任务不再碰 Ducter 自己的数据
en: Plainer words in a task, and tasks never touch Ducter's own data
-->

**Calls**
- A call you ask for while you're here goes now; your quiet hours only hold calls Ducter starts on
  its own. When it's late or early where they are, the card says so with their clock and offers
  **Call now**; never before 8:00 or after 21:00 their time. Calls to your own number have no hours.
  US and Canadian numbers are placed in the right time zone by area code.
- What happened is said as it was: an automated message (voicemail, or Google Voice screening, with
  how to let it through), no answer, didn't connect, or didn't go through.
- The call card puts Tuwa's own wording under a fold, in rows; the Tuwa card in Settings says
  plainly what Ducter turned off there.

**Tasks**
- No task ever works in Ducter's own data folder.
- The opened task: **Pause** and **Cancel task** at the top, no needless "got it" under your
  messages, the composer empties when you send, runner notes in plain words, and commands are no
  longer called browsing.

## 0.0.20 - 2026-11-11

<!-- whats-new
zh: 能给伙伴发图片了，事情做出来的图也直接出现在对话里
en: Send screenshots and photos; what a task makes shows up in the conversation
zh: 说「画一张…」就画给你，点开大图左右滑着看
en: Ask it to draw something; tap a picture to see it big and swipe through
-->

**Pictures, both ways**
- Send your partner a screenshot or a photo: the picture button, paste, or drag and drop, up to
  10 at a time, in the conversation, in a task or with a New task. On your phone they're made
  smaller and anything stored inside them (where a photo was taken, too) is removed before they
  leave. If one doesn't go up, your words and the picture wait with **Retry**.
- What a task makes worth seeing (a screenshot that shows it works, a picture it drew, a file)
  appears under your partner's words. Say "draw…" and a task on Codex draws it.
- Tap a picture to open it: pinch or double-tap to zoom, swipe through every picture, swipe down
  to close; **Save**, **Share**, **Copy**, and **From** the task that made it. On the Mac, Space,
  the arrow keys, ⌘C and drag to Finder.
- An AI agent that can't see pictures says so when you start a task with some.

**Your other AI agents: connect with one tap (needs Nowledge Mem 0.10.118 on the computer Ducter
lives on)**
- Settings › Partner › Your other AI agents now has **Connect**: Ducter uses your own Nowledge Mem
  sign-in to let your terminal Claude Code or Codex reach it, as its own identity and only in your
  "Only me" place, and says exactly that before you tap. **Disconnect** turns it all off. If Mem
  says no, you see why and what to do in Mem; Ducter never tries another identity or key. With an
  older Mem, the section says to update it first.
- **Who can reach it › Nobody** now still brings back the answer to a message you asked it to send.

**Fixes**
- A task that only reads (on Codex) can report back again: its report, checkpoints and history
  search were all refused before, so it stopped without a word.

## 0.0.19 - 2026-11-11

<!-- whats-new
zh: Ducter 更新后，手机上开着的页面会自己换成新版
en: A page left open on your phone moves to the new version after Ducter updates
zh: 新建不再列出找不到电脑的旧文件夹
en: New task no longer lists old folders on a computer Ducter can't find
-->

**Fixes**
- The phone and browser load the new page by themselves once your Ducter has updated (when
  nothing is open and nothing is unsent), instead of drawing the old one until you close the app.
- **New task** leaves out a folder whose computer Ducter no longer knows; it couldn't start there.

## 0.0.18 - 2026-11-11

<!-- whats-new
zh: 新建时贴一个 Git 地址，就能在任意一台电脑上克隆
en: Paste a Git address in New task to clone it onto any of your computers
zh: Ducter 的东西都放在 ~/ducter 里，一眼就找到
en: What Ducter makes on a computer now lives in one folder you can see, ~/ducter
-->

**New task: one Ducter folder, and projects from a Git address**
- Each computer has one folder of Ducter's own, `~/ducter`: the projects it cloned for you in
  `~/ducter/projects`, and new tasks' working copies in `~/ducter/worktrees` (tasks already
  running keep theirs). If a `~/ducter` is already yours, Ducter leaves it alone and uses
  `~/ducter-work`; set `DUCTER_FOLDER` to choose another place.
- **Add from a Git address…** in the folder list clones a repository (`https://…`,
  `git@host:owner/repo` or `owner/repo` for GitHub) onto the computer you choose, from the phone
  too, with that computer's own git sign-in. It says where it goes, shows **Cloning…**, and says
  plainly when the repository isn't there, that computer has no access, or it can't reach it.
- **Find a folder…** looks through any of your computers' folders, one level at a time, from the
  phone and the browser too; **Use this folder** adds it as a project there.
- The folder list no longer guesses which folders hold code: it lists the folders you used and
  added and the projects in each computer's Ducter folder. With nothing there yet it offers the
  ways to get one, never only **No folder**; a computer whose Ducter is older says to update it.
- `ducter uninstall --all` removes tasks' working copies in both places and never the projects
  Ducter cloned for you (its listing says so).
- With your home on a server and Claude Code only on your Mac, picking Claude Code for a project
  on the server switches to the same project on the Mac when it's there (matched by its Git
  address), or asks you to pick or clone one there.

**Autofill on real sites**
- Tried end to end on real pages for the first time (a sign-in, a details form, a test-mode
  checkout); several things that broke there are fixed: a task naming something saved now always
  gets Ducter's own browser, one OK per sign-in instead of two, a value is never typed into a field
  the page swapped under it, payment buttons drawn by the page are found, and dropdowns can be
  chosen.

## 0.0.17 - 2026-11-11

<!-- whats-new
zh: 从手机更新 Mac 不再卡住
en: Updating your Mac from your phone no longer stalls
zh: 手机上的自动填写和「以后」能力图标回来了
en: Autofill and the coming-later abilities show their pictures on the phone
-->

**Fixes**
- **Update** on a Mac, asked from your phone, no longer stalls: the copy already checked when it
  was downloaded is not sent to macOS's Gatekeeper a second time just before the restart (that
  check could hang for two minutes, and the update was then dropped).
- The phone shows the Autofill tab's keyring and the **Use a computer** and **Use a phone** chips
  again, when your Ducter runs from the installed binary (a server).

## 0.0.16 - 2026-11-11

<!-- whats-new
zh: 新建时能选别的电脑上的 AI agent
en: New task offers every AI agent, on whichever computer it is
zh: 新建时选模型和思考深度，下次还记得
en: Pick the model and how hard it thinks in New task; it remembers
-->

**New task: who, which model, how hard it thinks**
- **Who does it** lists every AI agent you have, on every computer. When your folder is on your
  server and Claude Code is on your Mac, Claude Code is there, marked with the computer it's on: picking it moves the
  task to the same project on your Mac (with its branch), or asks you to pick a folder there.
- Under the AI agent you pick: its **Model** (the ones your account offers, read from the agent
  itself) and its **Effort** (**Low**, **Medium**, **High**, **Extra high**, **Max**, as that
  model offers). The suggested model and the model's own default are already picked; your last
  choice is remembered for each agent. The task keeps its effort when it resumes.
- `ducter task --agent claude-code/opus --effort high` does the same from the command line.

**A task's working copy, in your words**
- A task's folder and branch keep the language you wrote in: a task called 修复登录页 works in
  `ducter/修复登录页`, not `ducter/task`.
- **Open** lists every terminal you have that can open a folder: Terminal, iTerm2, Ghostty, Warp,
  and con (from its 0.1.0-beta.177).

## 0.0.15 - 2026-11-11

<!-- whats-new
zh: 在 Mac 上加文件夹，家在服务器上也行
en: Add a folder on your Mac even when Ducter lives on a server
zh: 一键打开任务的工作副本：Finder、终端或编辑器
en: Open a task's working copy in Finder, Terminal or your editor
-->

**Your own development work, beside Ducter's**
- **Add a folder** works on your Mac when your Ducter lives on a server: pick the folder there,
  and tasks in it run on that Mac (it needs to be doing tasks for that Ducter). Its branches show
  in **New task**, and when folders are on more than one computer each says which.
- A task's working copy now has a name you can tell apart: `~/.ducter/worktrees/<repo>/<branch>`.
  The opened task shows its path, and **Open** takes you there: **Show in Finder**, **Open in
  Terminal**, or your editor (Cursor, Visual Studio Code, Zed).
- **New task** is **新建** in Chinese.

**Calls, and what's coming**
- **Calls** is on your Ducter's card in Your devices again: tap **+** to connect Tuwa, or open it
  to set the daily limit. **Use a computer** and **Use a phone** show there as coming later.

**Apps and updates**
- The iPhone, iPad and Android apps say when the Ducter they talk to is older than the app, with
  **Update it**.
- A Mac too old to update from your phone says the one step: update it once on that Mac.
- The Mac app keeps its own log (`~/Library/Logs/co.nowledge.ducter/app.log`), and **Restart
  Now** asks again if the app hasn't quit.
- Autofill has its own clay keyring.

## 0.0.14 - 2026-11-11

<!-- whats-new
zh: 伙伴能替你打电话、付款前给你看清楚再付
en: Your partner can make calls for you and pay with your OK on every payment
zh: 看它在浏览器里做事，随时换你来，用完还给它
en: Watch its browser work, take a turn yourself, then hand it back
-->

**Phone calls**
- Your partner can call a restaurant, a clinic or a shop for you, through Tuwa (you need a Tuwa
  account; connect it in Settings › Accounts by approving on your phone). Every call shows you
  who, what it may say and what it won't, whose voice and the likely cost, and waits for your
  **Call**.
- A question from the other end comes to you at once, even in quiet hours; the result says what
  was agreed. It never calls in your quiet hours or outside 9:00–20:00 where the other person is,
  keeps to a daily limit, starts every call by saying it's an AI calling for you, and never
  dials emergency numbers. Mainland China numbers aren't reachable yet.

**Watch it browse, take a turn**
- **Watch it browse** shows Ducter's browser live on your phone, iPad, Android or Mac, with what
  it's doing in one quiet line. **My turn** lets you use the page yourself (sign in, a two-step
  code, a payment check) while it can't see or touch it; **Hand it back** and the task goes on,
  told what changed.

**Autofill**
- Save a sign-in, a card or your travel details once in Settings › Autofill. Your partner fills
  them in for you without ever seeing them, on the right site only. Every payment asks first:
  the shop, the amount, what for and the card, with its security code typed each time and never
  kept.

**Starting work by hand**
- **New task** is one quick card: the words first, then one row for the folder, branch,
  computer, who does it and **When it starts**: **Now**, **At a time**, **Every …**, **When
  something happens**, or **Keep going until …**. ⌘↩ starts it; ⇧⌘↩ starts it and keeps the
  card open for the next one.
- **Add a folder** makes a project of your own; On hand's **By project** shows each task's kind
  and when it runs next.

**iPad and foldables**
- On a wide screen, On hand or an opened task can take the whole screen, as on the Mac, and come
  back beside the conversation in one move (⌘2, the header's button or Esc).

**Updates and settings**
- The Mac app finds a new version even when GitHub is busy, and you can update a Mac from your
  phone: it downloads, checks it, and restarts once its work is at a safe stop.
- The Accounts card names every account plainly (Gmail · weyl.gu, Slack · your workspace) and
  says why one isn't read; Settings' switches, headings and buttons line up on every screen.

## 0.0.13 - 2026-11-11

<!-- whats-new
zh: 让伙伴看邮件，它会用你真正连着的账号
en: Ask about your mail and your partner uses the accounts you connected
zh: 安卓 App 在设备卡片上显示为 App
en: The Android app shows as the app on its device card
-->

**Accounts through OOMOL**
- Asking your partner about your mail no longer ends in "not connected": OOMOL's search lists
  every service it knows, and Ducter now offers your partner only the ones you have an account
  for (Gmail, Slack…), asking each of them when the first answer has none.

**Android**
- The Android app's device card says it's connected through the Ducter app, not the browser,
  even after you rename the phone.

## 0.0.12 - 2026-11-10

<!-- whats-new
zh: 安卓 App 来了：从 GitHub 发布页下载，之后自己更新
en: Ducter for Android: get it from the GitHub release; it updates itself
zh: 折叠屏打开时，对话和手头的事分在折痕两边
en: On a foldable, the conversation and On hand meet at the fold
-->

**Android**
- A Ducter app for Android, with each release on GitHub (`Ducter-<version>-android.apk`): scan
  the QR code from `ducter pair`, paste the link, or type the address and code, and it opens
  straight into the conversation, edge to edge, in light or dark.
- It updates itself: when a version is out, one card says what's new in your language; **Update**
  downloads it from GitHub, checks it against the release and that it's signed the same way, and
  hands it to Android. Touch and hold the icon › **Check for updates** to ask now.
- On a foldable, open like a book: the conversation on one side of the fold, On hand or the task
  on the other. Half-open on a table: the conversation above, On hand below. Folded: one column.
  Folding and turning never reload the page. Chrome on a foldable gets the same split.
- Notifications in the Android app are not in this version; Ducter in Chrome still notifies you.

**Your agents, in clay**
- Each AI agent's coin is now its own mark, sculpted in clay: Claude Code's starburst, OpenAI's
  knot for Codex, DeepSeek's whale, pi's blocks. Signed out, the same shape in grey clay; at work,
  it rocks gently on its spot.

## 0.0.10 - 2026-11-10

<!-- whats-new
zh: 又能读 OOMOL 里的邮件和账号了
en: Mail and accounts through OOMOL work again
zh: 设备名字旁有支小铅笔，点一下就能改
en: A small pencil by each device's name: click to rename it
-->

**Accounts through OOMOL**
- OOMOL renamed the tools its hosted service offers, and every read of your mail failed. Ducter
  now works out what each of a connection's tools does from what it takes, so a rename on their
  side keeps working; one it can't make sense of any more still works as a plain connection,
  asking before anything that isn't marked read-only.

**Renaming a device**
- A quiet pencil sits by every name you can change, on the Mac and on the phone; this Mac can be
  renamed too (it changes the name your other devices see). Long names wrap on the phone's card.

## 0.0.9 - 2026-11-10

<!-- whats-new
zh: App 支持 iPad 和 iPhone Duo；宽屏时对话和手头的事并排
en: The app runs on iPad and iPhone Duo; wide screens show On hand beside the chat
zh: 伙伴也能用 DeepSeek Harness 或 pi 想事情
en: Your partner can now think with DeepSeek Harness or pi
-->

**iPad and iPhone Duo**
- The iPhone app is now one app for iPhone and iPad (same TestFlight link): every orientation,
  Split View, Slide Over and Stage Manager; turning or resizing keeps what you were reading and
  typing.
- On a wide screen the conversation stays on the left and On hand, or the task you opened, stands
  beside it. Narrower, it is one column as on a phone.
- With a keyboard: ⌘N new task, ⌘1 conversation, ⌘2 On hand, ⌘3 your devices, ⌘4 partner, ⌘,
  Settings, ⌘K the box to write in, Esc back one level. Sheets open in the middle on an iPad.
- An iPad calls itself an iPad: "this iPad" in the copy, "iPad · Ducter" in your devices.

**Your partner on DeepSeek Harness or pi**
- In Settings › Partner, DeepSeek Harness and pi can now go in the socket next to Claude Code and
  Codex, with DeepSeek's **V4 Pro** (smartest) or **Flash** (faster replies). A server with only a
  DeepSeek key works as it is: your partner thinks with DeepSeek Harness and says why.
- On every AI agent your partner only reads and decides: on these two as well, it can't change
  your files or run commands itself (checked, not just asked); its tasks do the work.
- On DeepSeek Harness, Ducter's own instructions are its partner's real system prompt, its long
  conversations compact where Ducter sets, and only the model call goes to DeepSeek.

**Under the hood**
- DeepSeek Harness 0.2.2-rc.1 verified; a look-up on the web is never answered from memory.

## 0.0.8 - 2026-11-10

<!-- whats-new
zh: 设备卡片重做；主动提醒只在需要时开口
en: Redesigned device cards; heads-ups only when something needs you
-->

**Devices, as character cards**
- Each device is one card: its clay, its name (rename in place), one line of state, its AI
  agents as coins (a dot when one has an update; tap for details), a few switches, and one
  Disconnect. The command line folds into its computer's card.
- Updates say the truth: no stale "didn't update" once a device runs the new version, a Mac that
  does tasks for your server restarts its helper after the app updates, and release notes show in
  your language or not at all.
- Try it on 上网 now shows the page from your server's browser on the Mac app too.

**Heads-ups from your accounts, with restraint**
- Once you say yes after adding an account, your partner keeps an eye on mail, calendar, GitHub
  and chat, and speaks only when something needs you: a morning note of at most 3 things (none on
  a quiet day), and right away only when it can't wait.
- It never sends, replies, pays or deletes on its own, never keeps mail itself, and never says
  how much it read. 有用 / 这类不用告诉我 teach it.

**Nowledge Mem in tasks**
- Tasks use your own Nowledge Mem plugin under your partner's identity; turning memory off in
  Ducter turns it off inside tasks too. Ducter offers to install the plugin where it's missing, if
  you use Mem. Ducter stays complete without Mem.

**Under the hood**
- Lighter and cheaper background work (batched judging, no-tool one-shots), budgets on every
  prompt and tool list, Claude Code 2.1.322 and pi 1.5.1 verified.
- On Ubuntu 24.04 as a normal user, Ducter's browser gives the one line that lets its Chrome keep
  its sandbox.

## 0.0.7 - 2026-11-10

**Your tasks know which computer to run on**
- With more than one computer (say a server and a MacBook that does tasks for it), your partner
  picks the computer and the AI agent together, from what the task needs: a repo, browsing, your
  signed-in sites, a Mac app, a long run. Each task says where it runs ("在 hel 上 · 用 Ducter
  自己的浏览器"), and why on a tap.
- It asks only when it matters: the right computer is asleep (wait for it, the default, or do it
  elsewhere now), or a task would get more access, like your Chrome. Equal computers never ask.
- Switch who and where from one sheet. Tasks move between computers (a repo task pushes its
  branch first); New task offers a computer when there's a real choice.
- "我要合电脑了": one card moves what can move to an always-on computer.
- A Mac that does tasks for your server can now browse too, in your Chrome first.

**Updating, calmly**
- Restart to update shows "Putting the new version in, back in a moment", then the window goes;
  no blank, frozen window. The new version says once that it was updated.
- "Up to date" always says when it was checked; Ducter checks every hour, and again as soon as a
  newer app connects.

## 0.0.6 - 2026-11-10

**Notifications on the iPhone app, from any Ducter**
- The iPhone app now gets notifications from your own Ducter on any computer, with no Apple key
  on that computer: they go through a small notification relay at ducter.ai.
- What a notification says is encrypted on your Ducter and opened only on your phone; the relay
  and Apple see a neutral "Ducter needs you", a device token, and the time. Go and Hold still
  work from the notification.
- A Ducter with its own Apple key can keep sending directly. Disconnecting a phone stops its
  notifications at once.

## 0.0.5 - 2026-11-10

**Accounts through OOMOL's hosted service work**
- Hosted by OOMOL now connects at the right address with a key from console.oomol.com/api-key:
  a **Get a key** button opens the page, the key is masked with Show, and Return adds it. After
  adding, it says which accounts it can now read (Gmail, Discord, …), or that none are connected
  in OOMOL yet, with a link.
- Every refusal says why (no key, wrong key, can't reach) in the warning look, never in the
  success look.

**Devices, tidier**
- The command line on a computer folds into that computer's card ("The command line is
  connected too") instead of showing as its own device.
- Every card renames in place, phones and the home included; two phones with the same name get
  "· 2". Cards say what each device is in plain words, when it was last seen, and what it does.
- **Let this Mac do tasks for your server:** one switch on the Mac's card (and in Settings › Where
  it runs). It keeps running in the background and at login; turning it off removes it and
  disconnects it on the server. `ducter service install --worker` works on a Mac too.
- The right side of Devices is one scroll; nothing is clipped.

**Each AI agent's version**
- Device cards show the version of Claude Code, Codex, pi and DeepSeek Harness on each computer,
  where that copy came from, and an Update button when its own channel has a newer one. It waits
  until nothing is using it, checks the new version answers, and goes back where it can.
  A copy that came with the Codex app updates with the app. `ducter update --agents`.
- The night update (off by default) only installs versions Ducter has checked.

**Browsing, easier to trust**
- **Try it** on 上网 opens a live view of a page in Ducter's own browser; `ducter browser check`
  does the same from the terminal. Browser results say which browser and machine they came from.
- Your partner tells you a task's result in your language, even when the AI agent reported in
  English.

**Phone and site**
- ducter.ai fits every phone width; docs tables read as lists on narrow screens.
- Settings choices on the phone stack instead of spilling out of their pill.

## 0.0.4 - 2026-11-10

**Update in place, from the app**
- Each computer's card in Devices shows its Ducter version and, when a newer one is out, an
  Update button. The update downloads from GitHub, checks its checksum, waits for running work to
  reach a safe point, restarts, and puts the old version back on its own if the new one isn't
  healthy. `ducter update [--all] [--check]` does the same from the terminal; an optional night
  update runs in quiet hours.
- Device cards are redone: rename a computer by clicking its name, disconnect with a confirm.

**A Ducter on a server can browse**
- Add 上网 / Browse the web on a Linux server with one tap (or `ducter ability add browser`):
  tasks browse in Ducter's own headless Chrome.
- When a site needs you to sign in, a card opens a live view on your Mac or phone and you sign in
  yourself; the AI agent sees nothing meanwhile and never reads password or code fields. Signed-in
  sites are listed per computer, with Sign out.

**Settings, in one place**
- The Mac app's Settings is one window with tabs: Partner, Notifications, Accounts, Look and
  sound, Where it runs, Updates and about. The phone has the same sections.
- The Partner tab shows what your partner actually thinks with, on the computer it lives on: a
  Codex-only server says Codex, and only signed-in AI agents can be picked.
- What your partner does by itself and what it asks you first is written in everyday words.

**An opened task reads like the agent tells it**
- The agent's own words come first; the steps between them fold into one line you can open.
  Steps say what was done, and a "not found" while looking around is no longer shown as an error.
- What you asked sits in a small card. Keys and tokens you paste are hidden everywhere Ducter
  shows a task (the home hides them before anything leaves it).
- When the agent is waiting for you, its question sits right above the box you answer in.

**First look**
- Your partner greets you by name and time of day, with everyday things to start with, taken
  from what your Ducter knows (your accounts, recent tasks, folders), not developer examples.
- Each AI agent has its own clay coin (pi's carries its logo; the others their names, as their
  makers' terms ask), and it moves while its task works.

**Command line**
- When the Mac app is connected to a Ducter on a server, `ducter status`, `say`, `task` and the
  other home commands go there and say so (`→ your.server`); machine commands stay on this
  computer, and `--local` forces it. `ducter connect` / `disconnect` for any computer.

**Known limits**
- Coming from 0.0.3, update once with the installer (`curl -fsSL https://ducter.ai/install.sh | sh`);
  from 0.0.4 on, the Update button and `ducter update` do it.
- In-place updates and server browsing were tested with fakes and a local Chrome, not yet on a
  real server: please report anything odd.

## 0.0.3 - 2026-11-10

**Servers that just work**
- `ducter domain your.domain`: checks your DNS, sets up HTTPS with Caddy, and prints a code for
  your phone and Mac. It tells apart "DNS or ports" from "Ducter isn't running" and says what to
  run next.
- After install, `ducter` works right away in the same shell; the service survives logout and
  reboot.
- A server with only Codex signed in now uses Codex for your partner.
- `ducter uninstall --all --yes` cleans up everything Ducter added, for a fresh start.

**For AI agents**
- Skills in `skills/` (deploy, operate, troubleshoot), also at
  `https://ducter.ai/skills/<name>/SKILL.md`, so your own agent can set up and run Ducter.

**iPhone**
- The iPhone app is in public beta: https://testflight.apple.com/join/Z4GvWt7t

**Mac**
- Settings › Connect to a Ducter on another computer, and back again.
- Folder tasks show only what changed and the Undo; no stray file count.

## 0.0.2 - 2026-11-10

**Talk to it like a messaging app**
- The conversation reads like iMessage: your words and your partner's in bubbles, a question as
  one small card with its action on the button, and plainer, shorter replies with no file paths
  or jargon unless you used them.
- The opened task shows what it did one quiet line per step, and On hand asks one question at a
  glance.

**Start work yourself**
- New task (⌘N): pick where, who, and say what; it starts right away with your own words.
  On hand can group tasks by project, with each branch and its changes.
- The `ducter` command can talk too: `ducter task`, `ducter say`, `ducter tail`, `ducter answer`,
  `ducter open`, `ducter merge`, `ducter undo`.

**Ordinary folders are safe to hand over**
- Before a task changes a folder that isn't a git repo, Ducter keeps a copy. You see what changed
  in plain words and can undo it all with one tap for 7 days.

**Better and safer under the hood**
- AI agents use their own browser and computer use first (in your Chrome, in a window of their
  own); Ducter's browser is the fallback.
- Your partner and tasks run on small 200K context windows, and your partner can only read and
  start tasks, never change files itself.
- A task's "done" is checked against its evidence; tasks only see their own part of the record.
- Quiet hours are on by default (23:00–08:00).
- Memory in Nowledge Mem is kept under your partner's own identity.

## 0.0.1-rc.1 - 2026-11-09

A release candidate for 0.0.1: the same build, cut first to check the release pipeline end to
end (signing, notarization, the Linux bundles). The notes are those of 0.0.1 below.

## 0.0.1 - 2026-11-09

The first early preview. Ducter is a personal AI you run yourself: you talk to one partner, and it
hands the work to AI agents on your own machines and comes back when it's done, with proof.

**Talk to one partner**
- One conversation with a named partner. It answers right away and starts the work at the same
  time; you see its words, not its plumbing.
- The partner thinks with Claude Code or Codex, signed in as you, on your existing plan.
- It can remember what matters across days through Nowledge Mem if you use it, and keeps long
  conversations in view on its own.

**Work that runs while you're away**
- Tasks run on Claude Code, Codex, pi or DeepSeek Harness, each in its own copy of your repo.
  A task reports back with what changed and the checks that passed; you merge with one tap.
- **On hand** shows every task at a glance and what is waiting for you. Decisions come with a
  default, and nothing that can't be undone happens without your Go.
- Keep going until a goal is met ("until CI is green"), wait for something to happen, or run a
  routine on a schedule.

**Your devices and accounts**
- A Mac app (Apple silicon, signed and notarized), a phone web client, and a server mode for a
  Linux machine. Another computer can do tasks for Ducter too.
- With OOMOL's `oo` signed in, one tap lets the partner read your mail, calendar and other
  accounts. Reads are logged; anything it would send or change waits for your Go.

**Install**
- `curl -fsSL https://ducter.ai/install.sh | sh` on a Mac with Apple silicon or a Linux machine.
  It checks the download's checksum and, on a Mac, Apple's notarization before installing.

**Known limits**
- Early preview: expect rough edges. Intel Macs are not supported yet.
- See the docs at https://ducter.ai/docs for install and what each page does.
