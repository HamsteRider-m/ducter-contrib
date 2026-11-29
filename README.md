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
    <td width="33%" valign="top"><img src="apps/site/public/art/ducter_working-160.webp" width="64" alt=""><br><b>2. It hands it off.</b><br>Each one becomes a task on an AI agent you already use, signed in as you, on your Mac, a Linux machine or a Windows PC (preview). A coding task gets its own branch. While they work, you hear nothing.</td>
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
  **Call**. It is one conversation on your Mac, your phone, iMessage, WeChat, Feishu / Lark, DingTalk,
  WeCom, Telegram or Slack, and it comes to you rather than waiting to be checked on.
- **Quiet, never a black box.** Open any task to see every step. Steer it in your own words, move it
  to another AI agent mid-way, or start a new task from any step it took.
- **Your agents, your plans, your computers.** It works through the AI agents you already pay for,
  each signed in as you, on your Mac or a Linux server you own. There is no Ducter account, no hosted
  workspace and nothing to pay us. It's open source, so nobody can wind it down for you
  ([why it exists](motivation.md)).
- **It remembers you, whichever model is thinking.** Its name, what it knows about you and how you
  like things are yours, not one model's. With [Nowledge Mem](https://mem.nowledge.co), what you
  decide in one AI tool is known in the others too.

## What it can reach

Only what you turn on. Anything that sends, pays, calls or can't be taken back waits for your **Go**.

<table>
  <tr>
    <td width="50%"><img src="apps/site/public/art/server_awake-240.webp" width="44" align="left" alt=""><b>Your computers and servers.</b> It lives on your Mac or a Linux server you own. Add a NAS, a cloud machine, another Mac or a Windows PC (preview) with one line (<a href="https://ducter.ai/docs/add-a-computer">Add a computer</a>; <a href="https://ducter.ai/docs/windows-worker">A Windows PC</a>).</td>
    <td width="50%"><img src="apps/site/public/art/coin_claude_code-96.webp" width="44" align="left" alt=""><b>The AI agents you already pay for.</b> Claude Code, Codex and the others you use, each signed in as you. No second bill; move any task to another agent, and your partner comes along (<a href="https://ducter.ai/docs/faq#which-ai-agents-does-it-work-with">Which agents</a>).</td>
  </tr>
  <tr>
    <td><img src="apps/site/public/art/ab_web-160.webp" width="44" align="left" alt=""><b>A real browser.</b> Its own Chrome window, apart from yours. Watch it from your phone, and take a turn when a page needs you (<a href="https://ducter.ai/docs/devices#browsing-the-web">Browsing the web</a>).</td>
    <td><img src="apps/site/public/art/ab_computer-160.webp" width="44" align="left" alt=""><b>Your Mac's apps.</b> It exports the Keynote deck or answers the mail in your Mac's own apps, with <b>Stop</b> in reach (<a href="https://ducter.ai/docs/devices#tasks-in-your-macs-apps">Use the computer</a>).</td>
  </tr>
  <tr>
    <td><img src="apps/site/public/art/ab_phone-160.webp" width="44" align="left" alt=""><b>A phone of its own, or yours.</b> An Android phone that runs on an Apple silicon Mac, or your own Android phone, borrowed for a while (<a href="https://ducter.ai/docs/devices#ducters-phone">Use a phone</a>).</td>
    <td><img src="apps/site/public/art/ab_call-160.webp" width="44" align="left" alt=""><b>Phone calls.</b> It rings a restaurant, a clinic or a shop for you, only after you tap <b>Call</b> (<a href="https://ducter.ai/docs/calls">Phone calls</a>).</td>
  </tr>
  <tr>
    <td><img src="apps/site/public/art/wait_mail-128.webp" width="44" align="left" alt=""><b>Your mail and calendar.</b> Say yes once, and a morning note brings only what needs you, each with a next step (<a href="https://ducter.ai/docs/accounts">Accounts</a>).</td>
    <td><img src="apps/site/public/art/set_chats-128.webp" width="44" align="left" alt=""><b>Your chat apps.</b> The same conversation in iMessage, WeChat, Feishu / Lark, DingTalk, WeCom, Telegram or Slack (<a href="https://ducter.ai/docs/chat-apps">Chat apps</a>).</td>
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

> **Early preview.** It runs today on a Mac (Apple silicon or Intel, macOS 13 or later) and on a
> Linux server; a Windows PC can do tasks for it, in preview. The iPhone app is in public beta.
> Expect rough edges ([what's new](https://ducter.ai/changelog)).

On a Mac (Apple silicon or Intel, macOS 13 or later), this installs the signed app and the `ducter` command, and opens it:

```sh
curl -fsSL https://ducter.ai/install.sh | sh
```

On a Linux server that stays on, add `-s -- --service`. Your Mac can then sleep while it keeps
working. Your iPhone ([TestFlight](https://testflight.apple.com/join/Z4GvWt7t)), Android phone or any
browser connects with a one-time code. A Windows PC can do tasks for your Ducter, in preview, with
Git for Windows and one PowerShell line:
[A Windows PC](https://ducter.ai/docs/windows-worker). Or paste one sentence into Claude Code or Codex and let it set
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
| Your laptop closes, and the agent stops. | Ducter can live on a Linux server you own, and keeps working while your Mac sleeps. |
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
