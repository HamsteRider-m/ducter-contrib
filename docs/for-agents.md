---
title: For AI agents
description: Let Claude Code, Codex or another AI agent install Ducter, set up your server and run it for you, with the Ducter skills.
order: 11
---

# For AI agents

You can hand Ducter's setup to the AI agent you already use. Ducter comes with three
[Agent Skills](https://docs.anthropic.com/en/docs/claude-code/skills), short instructions an
agent such as Claude Code or Codex follows:

| Skill | What your agent can do with it |
|---|---|
| **ducter-deploy** | Install Ducter on your Mac (Apple silicon or Intel, macOS 13 or later) or a Linux server, give it an HTTPS address in your Tailscale network or at your own domain, connect your Mac and phone, add a Mac, a Linux machine or a Windows PC (preview) that does tasks, update, or start over cleanly |
| **ducter-operate** | Look at your tasks, talk to your partner, start or follow a task, and bring decisions to you |
| **ducter-troubleshoot** | Run the check-up, read the logs and fix what usually goes wrong |

## Give them to your agent

Paste one sentence into it. For your Mac:

> Set up Ducter on this Mac for me. Follow the guide at
> https://ducter.ai/skills/ducter-deploy/SKILL.md

For a server, so your phone and Mac can reach it:

> Set up Ducter on my server for me, so my phone and Mac can reach it. Follow the guide at
> https://ducter.ai/skills/ducter-deploy/SKILL.md

Your agent reads the guide (you can read it too), asks you what it can't tell on its own, and
checks each step. [Get started](https://ducter.ai/start) shows the same sentences.

Or put them where your agent looks for skills, for Claude Code `~/.claude/skills/`:

```sh
git clone --depth 1 https://github.com/wey-gu/ducter /tmp/ducter
cp -R /tmp/ducter/skills/* ~/.claude/skills/
```

Each one is also a single file your agent can read by address:
`https://ducter.ai/skills/ducter-deploy/SKILL.md`, `…/ducter-operate/SKILL.md`,
`…/ducter-troubleshoot/SKILL.md`.

## What runs where

Before it changes anything, the skill has your agent work out which of these you want, and
asks you when it isn't clear:

- **Your Ducter runs on one computer**, your Mac (Apple silicon or Intel, macOS 13 or later) or a
  Linux server. Your conversation, tasks and settings are there. You never have two.
- **Your Mac app, your phone and the `ducter` command** connect to it. On a server they reach it
  over HTTPS, in one of two ways, and your agent asks you which first: **privately through
  Tailscale** (only your own devices, no domain, no open ports; your phone and Mac need the
  Tailscale app on), or **at your own domain** (from anywhere, with ports 80 and 443 open).
- **Other computers can do tasks** for it: a Mac, a Linux machine or a Windows PC (preview). They
  keep nothing of their own but the work in progress.
- **An AI agent** has to be installed and signed in on each computer that does the work. Claude
  Code, Codex, pi or DeepSeek Harness can also be your partner.
- Ducter only listens on the computer it runs on. On a server, Tailscale answers at the
  server's Tailscale name, or [Caddy](https://caddyserver.com) at your domain, and passes
  requests to it.

| You want | Ducter runs on | Your agent runs |
|---|---|---|
| Just your Mac | your Mac | the one-line install |
| A server that stays on, with your Mac and phone | the server | the install with `--service`, then `ducter tailscale` or `ducter domain` |
| Your Mac, reached from your phone through Tailscale | your Mac | the one-line install, then `ducter tailscale` on your Mac |
| A server that also does the tasks | the server | the same; nothing extra |
| Your Mac's repos used by a Ducter on a server | the server | the above, then `ducter worker` on your Mac |
| Another computer that does tasks (a server at home, a NAS, another Mac) | where it already lives | on that computer: the line from **Add a computer for tasks** |
| A Windows PC that does tasks (preview) | where it already lives | on that PC: the PowerShell line from **Add a computer for tasks** |

## Add a computer for tasks

In **Your devices › Add a device › For Ducter to do tasks on**, Ducter shows one line for the other computer and one
sentence for your agent there:

> Add this computer to my Ducter: follow the "Add a computer for tasks" section of
> https://ducter.ai/skills/ducter-deploy/SKILL.md and run `curl -fsSL https://ducter.ai/install.sh | sh -s -- worker <address> --code <code>`

Paste the sentence into Claude Code or Codex on that computer. The agent checks that the
computer reaches your Ducter, runs the line (it installs Ducter, joins with the code and keeps
it running), and tells you in one sentence if something is in the way: an expired code, a
network that can't reach your Ducter, no `curl`, or a computer Ducter doesn't run on. The app
shows the computer the moment it arrives. More: [Add a computer](add-a-computer.md).

## What it won't do

The skills tell your agent never to answer **Go** for you on anything that can't be undone, never
to pass on your connect codes or sign-in keys, and to ask before it removes anything. Starting
over with `ducter uninstall --all` erases your conversation and tasks, so it shows you the list
first.
