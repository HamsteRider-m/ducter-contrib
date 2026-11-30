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
- To remove a plugin, open its card's **⋯** and choose **删掉 / Remove**; the card asks once.

## Add a repository, or a single plugin

**插件仓库 / Plugin repositories** at the foot of the page lists the official repository and any you
added; **加一个插件仓库 / Add a plugin repository** adds another. From a terminal,
`ducter plugin add <folder-or-address>` still installs one plugin directly.

## Make your own look

A look is two small files in a folder: `ducter-plugin.json` (its name and who made it) and
`theme.json` (its colours for the light and the dark paper). Start one, check it, and watch it live
while you change it:

```
ducter plugin new theme ./my-look     # writes a look that already passes
ducter plugin check ./my-look         # the same checks Ducter runs before it installs one
ducter plugin dev ./my-look           # wear it now, and again every time you save
```

`ducter plugin dev` runs on the computer where Ducter runs. It checks the folder first, then every
open window (the Mac, the web and your phone) wears the look. Nothing is installed and the look you
chose stays chosen. Each time you save, the windows change with it; if a save doesn't pass (a colour
that can't be read, text too faint on its paper), the terminal says why and the last good version
stays on. Settings › 插件 / Plugins shows **正在试本地外观 / Trying a local look** with **停止 / Stop**
while it runs.

To stop, press Ctrl+C, run `ducter plugin dev --stop` from another terminal, or tap **停止 / Stop**.
Your own look comes back. When you're happy with it, `ducter plugin add ./my-look` installs it.

## Have my agent make one

Your own AI agent can write a plugin for you. Give it this one sentence and the address of
Ducter's plugin skill:

> "Make me a Ducter plugin. Install nothing yourself — check it and I'll tap install."

`https://ducter.ai/skills/ducter-plugin/SKILL.md` (the skill page is coming soon with the other
plugin kinds).
