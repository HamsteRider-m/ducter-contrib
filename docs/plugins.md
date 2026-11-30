---
title: Plugins
description: Looks and importers other people made, on one shelf. Try a look on the whole window before you keep it; anything that reads asks you first, in plain words.
order: 2.75
---

# Plugins

A plugin adds something to Ducter that someone else made: a **look** (colours and feel) or an
**importer** that brings your past conversations in from another app. Pages and connectors come
later.

Open **Settings › 插件 / Plugins**. At the top Ducter says which look you're using and how many looks
and importers you can still install.

## Looks

Each look is a card: a small window in its own colours, its name, and its character in a word or two
(**暖色 / Warm**, **冷色 / Cool**, **素色 / Plain** or **深色 / Dark**). A look only changes colours and
feel, and reads nothing. On the card: **试试 / Try it**, **装上 / Install**, **换上 / Use it** or
**正在用 / In use**, and **更新 / Update** when its repository has a newer version.

## Importers

Each importer is a row: the app's icon, its name, one fact (whether the app is on this computer, or
how many conversations it brought in), and **装上 / Install**, **更新 / Update** or **已装 /
Installed**. What it brings in shows in Past tasks, read only.

A plugin from outside Ducter's official repository says where it comes from: **Ducter 查过 /
Reviewed** (the official repository lists this exact version), **你加的仓库 / From your
repository**, or **你自己加的 / Added by you**.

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
- To remove a plugin, open its card's **⋯** and choose **删掉 / Remove**; the card asks once. Both
  its versions go; the conversations an importer brought in are hidden, not deleted, and come back if
  you install it again.

## Go back to the previous version

When a plugin updates, Ducter keeps the version you had, exactly as it was, and never runs it. If the
new one doesn't suit you, open the card's **⋯** and choose **回到上一个版本 / Go back to the previous
version**. A look you're using changes back in place; an importer keeps everything it brought in and
the yes you gave it. The newer version is offered again as **更新 / Update** whenever you want to try
it once more.

If an importer's new version fails the first time it runs, its row says **新版本没能带进来 / The new
version didn't work**, with **回到上一个版本** right there. One previous version is kept for each
plugin. From a terminal: `ducter plugin rollback <name>`.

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
