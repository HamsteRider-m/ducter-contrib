# 257: The plugin system, end to end: an audit from three seats, and a plan to make it excellent

2026-11-30. The author asked: "我们的 plugin 系统足够优雅么？今晚把这一块拉满？" This walks the
plugin system as it is on `main` after D731 (the one-grid Plugins pane): the person using it, the
author of a plugin, and Ducter itself. It covers Ducter's own system only. Where the best plugin
experiences elsewhere set a bar, it is stated as a principle, not as a product.

Claims are tagged **VERIFIED** (read in code or run here), **DOCUMENTED** (a design note, decision or
user doc says so) or **INFERRED** (reasoned, not run).

Read for this: D651, D655, D668, D670, D673, D675, D677, D678, D697, D731 in `design/decisions.md`;
`design/settings.md` (插件 / Plugins as a marketplace); `docs/plugins.md`, `docs/import.md`;
`packages/core/src/plugins/{manifest,ledger,theme,said}.ts`, `packages/core/src/imports/{plugins,repos,sandbox}.ts`;
`packages/cli/src/{plugin-new,plugin-check,plugin-cmd}.ts`; `apps/web/src/{market,plugins}.tsx`;
`apps/desktop/internal/views/plugins{,_market}.go`; and a fresh read-only clone of the official
plugin repository (`index.json`, three plugins: two importers and one look, its `scripts/index.ts`
and `test/host.test.ts`).

## 1. What exists today

| Piece | State | Tag |
|---|---|---|
| Kinds | `importer` (a sandboxed program that prints `ducter-import/1`) and `theme` (one token file, no code). `ui`, `connector`, `source` are reserved and refused with a message | VERIFIED `protocol/src/plugins.ts` `ACTIVE_KINDS`, `RESERVED_KINDS` |
| Manifests | Two formats: `ducter-plugin/1` (importer, D668/D670) and `ducter-plugin/2` (one `kind`, a closed `permissions` vocabulary; D673) | VERIFIED `core/src/plugins/manifest.ts`, `core/src/imports/plugins.ts` |
| Repositories | A git repo with `index.json` (`id, path, version, commit, hash`); the official one always present, the person's own added in one field | VERIFIED `core/src/imports/repos.ts` |
| Pinning | Every install pins a commit and a content hash (every file's path and bytes, sorted); a mismatch locks the card | VERIFIED `contentHash`, `checkout` |
| Review | "Ducter 查过 / Reviewed" means the official index lists this exact version and hash | VERIFIED `entryOf` |
| Sandbox | macOS Seatbelt (deny default, read only the declared paths' static roots, write one temp folder, exec only declared programs, deny network unless an online use); Linux bubblewrap with `--unshare-net`, `--cap-drop ALL`; no sandbox means no run (`sandbox_unavailable`) | VERIFIED `core/src/imports/sandbox.ts` |
| Consent | 它会 / 它不会 sheet before an importer installs; a wider read list, a new command or new network asks again on update; an unreviewed online reader needs a second tick | VERIFIED `widenedFor`; DOCUMENTED `docs/plugins.md` |
| Looks | Try on the whole window for ten seconds; install puts it on; one active look per home shared by the Mac and the web; a look that fails its hash is set aside for Pebble | VERIFIED `core/src/plugins/theme.ts` (`theme-state.json`), `apps/web/src/market.tsx` (`TRY_MS`) |
| Author tools | `ducter plugin new theme <dir>` and `ducter plugin check <dir>` for a theme only | VERIFIED `cli/src/plugin-new.ts`, `plugin-check.ts` |
| Shelf | D731: one grid of looks, importers as rows, the head says the look in use and what can still be installed | DOCUMENTED D731 |

The bones are good. Data-not-code for looks, a separate process with a declared read list for
importers, content-hash pinning, review as "this exact version is in the official index", and a
consent sheet that says literal paths are the right first principles. The weak places are in what
happens *after* the first install, in the author's loop, and in two schemas that never met.

## 2. The person using it

**Who:** C, a consumer a friend told "there are looks now"; H, the heavy developer bringing another
tool's history in; F, someone opening 插件 out of curiosity.

### 2.1 Discovering (the shelf)

- **The shelf froze on the day the home first looked.** `lookOne` cloned a repository into
  `<dataDir>/plugin-sources/<id>` once and, on every later look (hourly, or each time Plugins opens),
  re-read that same clone: there was no `fetch` or `pull` anywhere in the repository code. A plugin
  added to the official repository later never reached the shelf, the head's "还有 {a} 套外观、{b}
  个导入能装" undercounted forever, and 更新 / Update never appeared on an installed look or
  importer. Only adding a repository forced a fresh clone; the official one can't be re-added.
  **VERIFIED**: a failing test (`import-repos.test.ts`, "a git source's later commits reach the shelf")
  showed one plugin where the repository had two; **fixed in this pass** (§6).
  *Felt:* nothing at all, which is the problem: the shelf looks complete and is quietly stale; the
  person never learns a fix to the importer they use exists (放心 broken silently).
- With two looks and two importers the shelf has no browse problem; it has a supply problem (§3).
  The filter and search come back with a dozen (`todo.md`, D731 (7)). **DOCUMENTED**.
- `ducter plugin list` shows only importers ("No added reader is installed." with a look installed);
  the CLI and the pane disagree about what is installed. **VERIFIED** `plugin-cmd.ts` `what === "list"`
  reads `runtime.list()`, the importer runtime only.

### 2.2 Trusting

- Strong: literal paths, literal commands, the online tick, the hash lock, review bound to an exact
  version. **VERIFIED**.
- **"Online" is all-or-nothing.** An online use gets `(allow network-outbound)` on macOS and no
  `--unshare-net` on Linux, so a reader that needs one API host may reach every host. The card
  can't say *where* it goes because the manifest can't say it. **VERIFIED** `sandbox.ts` lines
  around `online ? "(allow network-outbound)"`. The v2 `permissions.network` list exists in the schema
  but is refused for importers ("keeps the v1 uses shape"). **VERIFIED** `manifest.ts`.
- **No signature, only a hash over a git transport.** The official review is the index at whatever
  the default branch says; anyone who can push to that repository (or redirect its URL) can change
  what "Reviewed" means. A detached signature over `index.json` with a key shipped in Ducter would
  make "Ducter 查过" mean Ducter, not GitHub. **INFERRED** (no signing code exists: VERIFIED by grep).
- The CLI still tells people "Open Settings › Import to say what it may read" and "Open Settings ›
  Import to see them"; since D678/D731 that place is Settings › 插件 / Plugins. **VERIFIED**
  `cli/src/i18n.ts` `plugin.added.consent`, `plugin.source.count`, `plugin.updated.consent`,
  `help.plugin` (en and zh). The official repository's README says the same stale place
  ("Settings › 导入 / Import … 可以带进来的 / Available"). **VERIFIED** in the clone.
  *Felt:* 卡住 for C: the place the terminal names has no install button.

### 2.3 Trying, installing, updating, rolling back, removing

- Trying a look is the best moment in the system: ten seconds on the whole window, a bar that says
  nothing is installed, Keep or Back. **VERIFIED** `market.tsx`. There is no try for an importer; a
  "preview" (run once into a throwaway view: "it would bring 214 conversations, newest 3 days ago")
  would turn the consent sheet's promise into a fact before the first real run. **INFERRED**.
- **No rollback.** An update replaces the folder in place (`rmSync(dir)` then `copyTree`); the
  previous version is not kept. If an update breaks an importer, the only way back is **删掉 /
  Remove**, which hides everything that importer brought in. **VERIFIED** `imports/plugins.ts`
  install/update, `plugins/theme.ts` (the same for looks). *Felt:* 不放心: updating is a one-way door,
  so a careful person never updates (and §2.1 meant they were never told to).
- `plugin add <git-url>` clones twice (a peek to read the kind, then the runtime's own clone), and a
  repository install is a full, non-shallow clone of the whole repository per plugin. Fine at three
  plugins; slow at thirty, on a phone-hotspot worker. **VERIFIED** `plugin-cmd.ts`, `repos.ts`
  `checkout`. **INFERRED** cost.

### 2.4 When a plugin breaks

- A broken manifest, a hash mismatch or a newer-host range shows on the card and never runs.
  **VERIFIED** `entryOf`. A look that fails its hash falls back to Pebble. **DOCUMENTED** docs.
- A reader that fails mid-run returns `plugin_failed` with stderr; the import service writes only
  a validated stream, so a bad reader can't corrupt the Log. **VERIFIED** `parseImport`, D651.
- What's missing is the *ladder*: the partner doesn't offer "the last version worked; go back?"
  because there is no last version (§2.3), and nothing tells the plugin's author (no "copy a report"
  with the version, host version and stderr tail). **INFERRED**.

### 2.5 One plugin across the Mac, web and phone

- The active look is per home (`theme-state.json`), so the Mac, the web and the phone agree.
  **VERIFIED**. Importers run on the home; the phone's Plugins is the web's at 390. **DOCUMENTED** D731.
- A worker computer can't run an importer for an app that lives there (the home's sandbox reads the
  home's disk). The heavy developer whose other tool lives on a worker Mac can't bring it in.
  **INFERRED** from `createPluginRuntime` running locally; no worker path exists (grep).

## 3. The author of a plugin

**Who:** H writing a reader for their own tool, or a look; an agent asked "make me a Ducter plugin".

- **An importer author has no `new` and no `check`.** `ducter plugin new` scaffolds a theme only and
  refuses the rest; `ducter plugin check` on an importer folder says "a v1 manifest is an importer,
  not a theme" and exits 2. The documented path is "copy `plugins/t3code`". **VERIFIED**
  `plugin-new.ts`, `plugin-check.ts`. *Felt:* 累: the kind that brings the most value (your months
  of history) has the worst first ten minutes.
- **Two importer schemas, one of them dead.** `parseManifestV2` accepts an importer and
  `importerAsV1` re-expresses it, but nothing in production calls `importerAsV1`; `plugin add`
  refuses a v2 importer outright ("isn't installed yet; write ducter-plugin/1"). An online reader
  can only be written in v1. `docs/import.md` still says `importer` is "the only kind now".
  **VERIFIED** grep, `plugin-cmd.ts`, `docs/import.md`. *Felt:* 困惑: which format do I write?
- **No dev loop.** A look author edits `theme.json`, runs `check`, then `plugin add` again (refused:
  already installed), so they remove and re-add to see it. No `ducter plugin dev <dir>` that wears
  a folder live and reloads on save. **VERIFIED** (no watch code in `plugins/` or the CLI).
  The best plugin experiences make the first edit-to-pixels loop under a second.
- **The theme schema is undocumented for people.** `ducter-theme/1`, its tokens, motion and shape
  bounds live only in `protocol/src/theme.ts` and the scaffold; `docs/` has no page for writing a
  look. **VERIFIED** grep of `docs/`.
- **Testing and publishing.** The official repository's `scripts/index.ts` computes hashes and writes
  `index.json`; its host test only runs when the repository sits inside a Ducter worktree (relative
  import). A third-party repository author has no `ducter plugin index` to make a valid index, and
  no way to run the host's own gates outside a Ducter checkout. **VERIFIED** in the clone.
- The docs promise "Ducter's plugin skill" for an agent to follow, "coming soon". **VERIFIED**
  `docs/plugins.md`. For an agent-made plugin, `new` + `check --json` is that skill's backbone.

## 4. Ducter itself

- **Sandbox boundaries** (VERIFIED `sandbox.ts`): no sandbox, no run; reads are static roots of
  globs (a glob `~/x/**/*.sqlite` grants `~/x/`, said in the code), exec only declared programs and
  their interpreters, one temp folder writable, network denied unless online. Windows has no
  sandbox, so importers don't run there (consistent, but say it on the card: **INFERRED** the card
  says only "can't run").
- **Resource bounds:** a 5-minute timeout and a 512 MB stdout buffer, no CPU or memory cap. A
  runaway reader can hold half a gigabyte in the home's process before the parser sees a line.
  Streaming the child's stdout into `parseImport` line by line would bound memory and allow
  progress ("brought in 40 so far"). **VERIFIED** `runSandboxed` `maxBuffer: 512 * 1024 * 1024`.
- **Failure isolation:** good for both kinds (a separate process, a validated stream, a token file
  that falls back per token). **VERIFIED**.
- **Performance:** the passive look now fetches `--depth 1` at most hourly per repository
  (this pass). Installs still do full clones (§2.3).
- **The extension points.** Today's two kinds are the safe ones: a look is data, an importer is a
  one-way, read-only, sandboxed program. The reserved `ui`, `connector` and `source` kinds each
  open a channel that writes or sends. Of the candidates the author named:

| Next kind | Who it delights | New attack surface | Fits Ducter's core promise | Verdict |
|---|---|---|---|---|
| **Keep recipe** (a standing-work template: wakes, a judged goal, rules, what it asks) | C and F most: "装上：看着我的 PR 直到合并" or "每周一早上整理我的待办"; H shares their own babysits | None new: data only, run by Ducter's own Keep (D511) through its existing verbs and Go gates | Exactly: work that reports back only when it needs you | **Next** |
| Page (a small app shared, D405's sandboxed app) | C, visibly; 赏心悦目 | The apps sandbox exists; sharing adds supply-chain trust only | Adjacent | Second |
| Partner skill (instructions the partner or a task may use) | H | Prompt injection into the partner; D175 evals per skill | Partly | Third, data-only, eval-gated |
| Channel | C in a new chat app | Credentials and sending: the D61 floor | Yes but risky | Later, official only |
| Task harness | H only | Runs agents with the person's keys | Narrow | Not a plugin; an OAR adapter |

  A Keep recipe is the kind that most directly sells "hand it ten things, hear back only what needs
  you", and it is data, so it inherits the look's best property: nothing runs that Ducter didn't
  write. **INFERRED** (no recipe exists to test; the Keep model is DOCUMENTED in `design/standing-work.md`).

## 5. The five worst, by user moment

1. **Updating / discovering:** the shelf and its Update never moved after the first look (§2.1).
   Fixed here.
2. **Updating safely:** no rollback; the only way back from a bad update is Remove, which hides the
   history it brought (§2.3).
3. **Authoring an importer:** no `new`, no `check`, two schemas with one dead (§3).
4. **Trusting an online reader:** network is all hosts or none, and "Reviewed" rests on a git host,
   not a signature (§2.2).
5. **Following the words:** the CLI and the official README send people to Settings › Import, where
   nothing installs, and `plugin list` hides looks (§2.1, §2.2).

## Implications for Ducter

The principles hold (data over code, one process per reader, pins, literal consent). Excellence now
is in the life after install and in the author's first ten minutes. The ranked plan, by value:

| # | Item | User moment | Size | Files | Independent? |
|---|---|---|---|---|---|
| 1 | **A look reads the repository as it is now** (fetch `--depth 1` on the hourly look; offline keeps the last clone) | C/H: a new plugin and an Update arrive by themselves | S | `core/src/imports/repos.ts`, `core/test/import-repos.test.ts` | **Built in this pass** |
| 2 | **One CLI for every kind:** `plugin new importer`, `plugin check` for importers (manifest, entry file, icon ≤ 256 KB, read paths, host range, the content hash; `--stream <file>` runs `parseImport` on a sample), `plugin list` shows looks, every "Settings › Import" → Settings › Plugins | H authoring; C reading the terminal | M | `cli/src/{plugin-new,plugin-check,plugin-cmd,i18n}.ts`, `cli/test/plugin*.test.ts`, `docs/import.md` | Yes (CLI only) — **tonight, B** |
| 3 | **Keep the previous version; 回到上一个版本 / Go back to the last version** in the card's ⋯ and `ducter plugin rollback <id>`; the partner offers it once after an update that fails | C/H after a bad update | M | `core/src/imports/plugins.ts`, `core/src/plugins/theme.ts`, `core/src/imports/repos.ts` (update), protocol plugin answer, `cli/src/plugin-cmd.ts`; web `market.tsx`, Mac `plugins_market.go`, i18n both | Core/CLI yes; touches `repos.ts` update (merge after #1, no overlap in functions) — **tonight, A** |
| 4 | **`ducter plugin dev <dir>`**: wear a local look live, reloading on save, nothing installed; the same bar as Try with 停下 / Stop | H/agent authoring a look | M | `core/src/plugins/theme.ts` (a dev overlay, not the ledger), `core/src/ws.ts` (one frame), `cli/src/plugin-cmd.ts`; clients reuse the try bar | Touches `plugin-cmd.ts` (different branch from #2's; small merge) — **tonight, C** |
| 5 | **Docs for authors:** `docs/plugins-write.md` (a look's tokens and bounds, an importer, a repository and its index, `new`/`check`/`dev`), and the official repository README on Settings › Plugins | H; an agent following the plugin skill | S | `docs/`, the plugin repository's README | Yes (words only) — **tonight, D** |
| 6 | **One manifest:** `ducter-plugin/2` importers install (wire `importerAsV1`), `permissions.network` names hosts and the card says them; v1 read forever | H; C reading what an online reader reaches | M | `core/src/plugins/manifest.ts`, `core/src/imports/{plugins,sandbox}.ts`, `cli/src/plugin-cmd.ts`, docs | After #2 |
| 7 | **Host-scoped network** for online readers (Seatbelt `remote ip` by resolved host at run time; Linux via a tiny allow-list proxy) | C trusting an online reader | L | `core/src/imports/sandbox.ts`, tests | After #6 |
| 8 | **A signed official index** (`index.json.sig`, a key in Ducter; "Ducter 查过" requires it) | everyone: Reviewed means Ducter | M | `core/src/imports/repos.ts`, the plugin repository's `scripts/index.ts`, release runbook | Yes |
| 9 | **Stream the reader** (bounded memory, a progress line "已带进来 {n} 段") and an importer preview before the first real run | H on a large history | M | `core/src/imports/{sandbox,plugins,service}.ts`, both clients' import row | After #3 |
| 10 | **The next kind: Keep recipe** (`kind: "keep"`, data only, installed as an offer the person starts with one tap) | C and F: one tap to a thing Ducter keeps doing | L | protocol, `core/src/plugins/`, standing-work, both clients, docs; a decision first | Yes (design first) |

**Tonight, in parallel worktrees, in order of value:** A (#3 rollback), B (#2 one CLI), C (#4 dev
loop), D (#5 author docs). #1 is built. A and C both touch `plugin-cmd.ts` in separate
`what === …` branches and B touches its `new`/`check`/`list` branches and i18n; merge B first, then
A and C. D is words only and merges last so it can describe what B and C shipped.

**Summary.** The plugin system's bones are right: data over code, a sandboxed reader with a literal
read list, pins by commit and content hash, review as "this exact version". It wasn't excellent
because the shelf never refreshed after the first look (fixed here), an update was a one-way door,
an importer author had no `new`/`check`, two importer schemas never met, and "online" meant every
host. The next kind should be a Keep recipe: data only, and the clearest expression of Ducter's promise.
