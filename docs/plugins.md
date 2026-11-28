---
title: Plugins
description: Looks and importers other people made, on one shelf. Try a look on the whole window before you keep it; anything that reads asks you first, in plain words.
order: 2.75
---

# Plugins

A plugin adds something to Ducter that someone else made: a **look** (colours and feel) or an
**importer** that brings your past conversations in from another app. Pages and connectors come
later; their places are on the shelf already, marked **快有了 / Coming**.

Open **Settings › 插件 / Plugins**. At the top Ducter says what is installed and how many more the
official repository has. **全部 / All**, **装了的 / Installed** and **可以装的 / Available** pick what
the shelves show.

## The cards

Each card shows the plugin itself: a look draws a small window in its own colours, an importer
shows its app's icon meeting Ducter's page. Under it:

- its name and one plain line of what it does;
- where it comes from: **自带 / Built in** (Pebble), **官方 / Official** (Ducter's official
  repository), **Ducter 查过 / Reviewed** (the official repository lists this exact version),
  **你加的仓库 / From your repository**, or **你自己加的 / Added by you**;
- one line of what it touches, in plain words: a look says **只改外观，不读任何东西 / Changes only
  the look; reads nothing**; an importer names the places it reads and whether it goes online;
- what you can do now: **装上 / Install**, **试试 / Try it**, **换上 / Use it**, or **正在用 /
  In use**. **有新版本 / New version** with **更新 / Update** when its repository has a newer one.

## Try a look first

**试试 / Try it** puts the look on the whole window for ten seconds. Nothing is installed: a bar at
the bottom says so, with **留着 / Keep** to install it and **换回 Pebble / Back to Pebble** (or the
look you were on). After ten seconds, or if you leave the page, your look comes back by itself.

**装上 / Install** on a look installs it and puts it on at once. A look is only data: it has no
code, reads nothing of yours, never goes online and never changes how a page is laid out, so it
doesn't ask anything first. Pebble is always on the shelf, one tap away.

## Anything that reads asks first

**装上 / Install** on an importer opens a sheet before anything happens. It says, one fact each:

- **它会 / It will**: every place it reads, every command it starts and the plugin's own sentence
  for it, and that what it brings in shows in Past tasks, read only;
- **它不会 / It won't**: see your conversations with Ducter, change the files it reads, read anywhere
  not listed, and go online unless it said it would;
- where it comes from, its version and the exact version it is pinned to, and who made it.

If an importer goes online and the official repository hasn't checked that version, you tick one
more line before **装上** works. After it installs, Ducter tells you in the conversation what came in.

## When something is off

- **官方仓库现在连不上 / The official repository can't be reached**: what you installed keeps
  working; the shelf fills again when it can be read.
- **内容和登记的不一样，先不打开 / Its files don't match what was registered**: the card is locked
  and nothing installs or opens. A look already on that changed after it was pinned is set aside,
  and Ducter shows Pebble.
- **仓库撤下了它 / Its repository withdrew it**: it keeps working here; it won't get a newer version.
- To remove a plugin, open its card's **⋯** and choose **删掉 / Remove**; the card asks once.

## Add a repository, or a single plugin

**插件仓库 / Plugin repositories** at the foot of the page lists the official repository and any you
added; **加一个插件仓库 / Add a plugin repository** adds another. From a terminal,
`ducter plugin add <folder-or-address>` still installs one plugin directly.

## Have my agent make one

Your own AI agent can write a plugin for you. Give it this one sentence and the address of
Ducter's plugin skill:

> "Make me a Ducter plugin. Install nothing yourself — check it and I'll tap install."

`https://ducter.ai/skills/ducter-plugin/SKILL.md` (the skill page is coming soon with the other
plugin kinds).
