# 250: Windows support (issue #270): a Windows worker first, Ctrl hints, and what a Windows desktop costs

Issue #270 (HamsteRider-m, read 2026-11-29 with `gh issue view 270`; the owner answered "Will
support windows now"): a heavy multi-agent user whose beefy machine is Windows wants it as a
**worker** of a Ducter home on a Mac or Linux (near term), `⌘` hints shown as `Ctrl` in the web
client off a Mac, and later a native Windows build of `apps/desktop` and 用电脑 / Use the computer
there through cua-driver.

**Method.** Code read at `3d3394779` (main, 0.1.105) in a scratch worktree. Third-party code read
only from the installed `node_modules` (OAR `@botiverse/oar` 0.138.1, pi-coding-agent 1.7.0;
installed snapshots, which may trail their repos). Live facts from a real machine: **Windows 11 x64
10.0.26200** ("thinkpad-amd"; Git for Windows 2.51.2, Node 24.11, WSL 2.6.3 with Ubuntu 24.04),
reached over SSH through haswell. Everything run there lives in `C:\Users\WeyGu\ducter-dev\`, plus
the official Bun 1.4.4 install (`C:\Users\WeyGu\.bun\bin\bun.exe`, PATH left alone). Nothing was
signed in to and no system setting was changed. Both throwaway processes (a home and a worker) were
stopped with `taskkill /T /F`.

**Caveats.** The SSH session on that machine is **elevated** (Administrators, High Mandatory
Level) and its environment is not a desktop logon's (OpenSSH sets `SHELL=c:\windows\system32\cmd.exe`
and `HOME`; a normal logon sets neither). Anything that depends on privilege (symlinks, registering
a Scheduled Task) is therefore VERIFIED only for an elevated session, and is marked so.

What was on the machine before (checked first): an empty `C:\Users\WeyGu\.bun\install\cache`, no
`bun.exe`, no `ducter-dev` folder, no clone of Ducter. An earlier agent had started (only a cache
folder) and got no further.

---

## 1. Windows as a worker

### 1.1 How a worker works today (Linux and macOS)

- **Joining** (DOCUMENTED, `design/where.md` §"Add a computer for tasks", D347/D358): the home mints
  a one-time code and **one line** (`packages/core/src/lend.ts:14`:
  `curl -fsSL https://ducter.ai/install.sh | sh -s -- worker <address> --code <code>`). The site's
  `apps/site/public/install.sh` (`worker_main`, :254) installs the Linux bundle, runs
  `ducter worker <address> --code <code>` and then `ducter service install --worker`. The sheet
  asks 是哪种电脑？/ What kind of computer? with only **A Mac** or **A Linux server**
  (`apps/web/src/lend-view.ts:8`: `type LendKind = "mac" | "linux"`).
- **The worker** (`packages/cli/src/worker.ts`) dials **out** over a WebSocket (no inbound port),
  says hello with its harnesses (`probeHarnesses`, :91), widens its PATH with the login shell's
  (`startAgentPath`, :115, D363) and runs tasks with `@ducter/runner`'s worker host
  (`packages/runner/src/worker-host.ts`): worktrees under the Ducter folder (`places.ts:250`),
  harness sessions through OAR (`runner/src/oar.ts`, the only OAR importer), checks
  (`protocol/src/checks-run.ts`), clones, workbench, browser sidecar.
- **Staying up**: Linux, a systemd user unit (`packages/cli/src/remote.ts` `cmdService`, :496; a
  system unit as root, D347/D549); Mac, the LaunchAgent `co.nowledge.ducter.worker`
  (`remote.ts:423–487`, `launchdWorkerPlist`). Anything else: `service.linuxOnly`
  (`remote.ts:512`), VERIFIED on Windows: `ducter service status --worker` prints "ducter service is
  for Linux servers (systemd), and for a Mac doing tasks (--worker)…".
- **The artefact**: `packages/cli/build.sh` (`bun build --compile`, Bun pinned 1.4.4,
  `DUCTER_TARGET` passed as `--target`); `scripts/install.sh --linux` builds `bun-linux-{arm64,x64}`;
  `.github/workflows/release.yml` job "Linux bundles" (:137) tars them. No Windows target anywhere.
- **Self-update**: `packages/core/src/update.ts:95` `updateHow`: Linux `self`, Mac `app`, anything
  else `source` (no self-update); assets are `ducter-<v>-linux-<arch>.tar.gz` (:103).

### 1.2 What runs natively on Windows already (live)

| What | Result | Tag |
|---|---|---|
| `bun install` (Bun 1.4.4) in a fresh `git clone --depth 1` | 267 packages in 76 s, exit 0 (only change: `bun.lock` re-records `packages/cli` version 0.1.97 → 0.1.105, a stale lockfile, not a Windows issue) | VERIFIED |
| `bun packages/cli/src/main.ts version` | `ducter 0.1.105 (dev, bun 1.4.4, win32-x64)` | VERIFIED |
| `bun build --compile` **on Windows** | `ducter.exe`, 144.9 MB, 9.9 s; `ducter.exe version` runs | VERIFIED |
| `DUCTER_TARGET=bun-windows-x64 sh packages/cli/build.sh` **on this Mac** (cross-compile; the release can stay on ubuntu) | `PE32+ executable (console) x86-64`, 144.9 MB, 7.7 s (first run downloads the Windows Bun runtime); copied over, it runs: `ducter 0.1.105 (3d3394779, bun 1.4.4, single binary, win32-x64)` | VERIFIED |
| A **home** from source on Windows (`main.ts up --headless --no-desktop --port 7791 --data-dir …\home`, `DUCTER_SCRIPTED_MODEL=1`) | `/health` 200 after 3 s; `ducter pair --json` minted a code | VERIFIED (shallow: nothing beyond start and pair was exercised) |
| The **cross-compiled** `ducter.exe worker http://127.0.0.1:7791 --code … --name win-probe` | "win-probe joined Ducter", "Connected … as win-probe"; the home's `ducter devices --json`: `{"name":"win-probe","kind":"worker","platform":"win32-x64","computer":"thinkpad-amd","awake":true}`; it wrote `worker.json` and `updates\alive.json` | VERIFIED |
| `git worktree add` through the runner's own `planPlace` + `provisionPlace` on a scratch repo | worktree at `…\data\ducter\worktrees\my-repo\task-tprobe1` on `ducter/task-tprobe1`, files checked out | VERIFIED |
| `Bun.spawn(["sh","-c",…])` | Git for Windows' `sh.exe` (`C:\Program Files\Git\bin`, on PATH) runs it: MSYS bash, `MINGW64_NT-10.0-26200` | VERIFIED (only because Git for Windows put `Git\bin` on PATH; its default install puts only `Git\cmd` there; INFERRED from Git for Windows' installer defaults) |
| `Bun.spawn(["npm","--version"])` where `npm` is `npm.cmd` | runs (11.12.1); Bun resolves and starts `.cmd` shims, bare or by `Bun.which` path | VERIFIED |
| `Bun.which` | finds `git.exe`, `npm.cmd`, `tar.exe` (bsdtar 3.8.8, System32), `curl.exe`, `schtasks.exe`, `wsl.exe`, `pwsh.exe`; **not** `du`, `lsof`, `pgrep`, `ps`, `cp` (Git ships `cp/du/ps/kill/ln.exe` in `Git\usr\bin`, not on PATH) | VERIFIED |
| `process.kill(pid, 0)` | works | VERIFIED |
| Mode bits | `chmodSync(f, 0o755)` does not throw; `stat` reads back `666`. `{ mode: 0o600 }` restricts nothing: the file's ACL is inherited from `%USERPROFILE%` (the user, SYSTEM, Administrators) | VERIFIED (mode) / DOCUMENTED (ACL inheritance, Windows default profile ACLs) |
| Long paths | Bun wrote a 570-char path; **git** in a worktree with a 374-char path: `warning: could not open directory …` (no `core.longpaths` set; the machine has `LongPathsEnabled=1`) | VERIFIED |
| Rename over a running `.exe` | `EPERM`; renaming the running exe **away** and the new one in: works | VERIFIED |
| `conhost.exe --headless ducter.exe version` | exit 0, output written (with VT escape noise) | VERIFIED |
| Symlinks, junctions, hard links | all work **in the elevated session**; Developer Mode is off (`AllowDevelopmentWithoutDevLicense` unset), so an ordinary unelevated logon gets `EPERM` for `symlinkSync` (junctions and hard links need no privilege) | VERIFIED (elevated) / DOCUMENTED (SeCreateSymbolicLinkPrivilege or Developer Mode) |
| Defender | real-time protection on; neither `ducter.exe` was flagged | VERIFIED (one machine, one build) |

So the **transport, pairing, hello and git** already work natively. What breaks is everything that
assumes a POSIX environment around them.

### 1.3 Every POSIX assumption on the worker's path (file:line)

Ranked by what it breaks. "Blocker" means a task on a Windows worker can't run correctly.

**A. Environment variable names (blocker, the biggest finding).** On Windows `Object.entries(process.env)`
yields `Path`, `SystemRoot`, `ComSpec`, `PATHEXT`, `USERPROFILE`, `APPDATA`… (VERIFIED: `keysPath:
["Path"]`). Ducter's allowlists compare names case-sensitively against POSIX names:

| File:line | What | Live effect on Windows |
|---|---|---|
| `packages/runner/src/child-env.ts:26–36` (`BASE`), `:62` (`allowedFor`) | the harness child's allowlist (D102) | VERIFIED: a Claude Code child keeps only `HOME,LOGNAME,SHELL,TEMP,TMP,USER`; the overlay **removes** `Path, PATHEXT, SystemRoot, SystemDrive, windir, ComSpec, USERPROFILE, HOMEDRIVE, HOMEPATH, APPDATA, LOCALAPPDATA, ProgramData, ProgramFiles…, USERNAME, COMPUTERNAME, OS, PROCESSOR_*, PSModulePath`. `claude.exe`, `codex`, `node` would start with no PATH, no profile folder (they find `~` through `USERPROFILE`; `HOME` is unset in a normal logon) and no `SystemRoot` (Winsock and crypto need it) |
| `packages/protocol/src/tool-env.ts:8–12` (`BASICS`) | git/nmem/gh helpers' env | VERIFIED: `gitEnv()` keeps `APPDATA,HOME,LOCALAPPDATA,LOGNAME,SHELL,TEMP,TMP,USER,USERPROFILE`; no `Path`, no `SystemRoot`. `git ls-remote https://…` still worked here, but hooks, Git Credential Manager and gpg under it see no PATH |
| `packages/protocol/src/checks-run.ts:53` (`KEEP`), `:73` (`env.PATH`) | project checks | INFERRED from code: `checkEnv` drops `Path`, so `resolveOnPath(argv[0], env.PATH)` gets `undefined` and **every check is "not found"**. (Its `:68` already splits with `;` on win32: the one place that knew.) |

**B. PATH split and joined with `:` (blocker).**

| File:line | Effect |
|---|---|
| `packages/core/src/agent-path.ts:141, :147` (`agentPath`, set into `process.env.PATH` by `widenAgentPath` on every worker start and probe) | VERIFIED: the original `;`-list survives by accident (split on `:` and rejoined), but every directory Ducter adds is glued on with `:`: the last entry became `…\con-terminal:C:\Users\WeyGu\.local\bin:C:\Users\WeyGu\.bun\bin:…\tools\node\bin:…\tools\bin`, one broken entry. **`%USERPROFILE%\.local\bin` is where Claude Code's native installer puts `claude.exe`** (OAR `runtimes/claude/installation.js:15`; Claude Code docs), so a person whose installer didn't reach the service's PATH has no Claude |
| `agent-path.ts:95, :102` (`savedLoginPath`, `parseLoginPath`: `.filter(p => p.startsWith("/"))`) | drops every Windows directory |
| `agent-path.ts:111` (`captureLoginPath`: `$SHELL -lic`, fallback `/bin/sh`) and `packages/cli/src/main.ts:136` (`SHELL` forced to `/bin/sh` when it doesn't start with `/`) | VERIFIED trap: on Windows `bash` on PATH is `C:\WINDOWS\system32\bash.exe`, **WSL's**, and `bash -lic` printed WSL's Linux PATH (`/usr/local/sbin:…:/mnt/c/WINDOWS/system32…`). With `SHELL=/bin/sh` the spawn fails harmlessly, but nothing should run a login shell on Windows. (pi excludes System32's `bash.exe` for the same reason: `pi-coding-agent/dist/utils/shell.js:12`) |
| `agent-path.ts:123` (`saveLoginPath` joins with `:`) | |
| `packages/cli/src/remote.ts:388–389` (`servicePath`) | VERIFIED: `…con-terminal:C:\Users\WeyGu\.local\bin:C:\Users\WeyGu\.bun\bin:/usr/local/bin:/usr/bin:/bin` |
| `packages/core/src/worker-mem.ts:200` (person's own `nmem` outside the tools folder) | wrong split |
| `packages/core/src/gh-install.ts:40–42` | wrong split/join |
| `packages/core/src/agent-setup.ts:365, :531` | wrong join (and no win32 Node asset anyway, below) |
| `packages/protocol/src/repos.ts:187–191` (`DUCTER_FOLDER_ROOTS`, D455) | VERIFIED: `DUCTER_FOLDER_ROOTS=C:\code` → `{"roots":["C:\\Users\\WeyGu"],"explicit":false}`: the person's confinement is **silently ignored** (split on `:` and `startsWith("/")`) |

**C. `/` as the only separator and "absolute = starts with /".**

| File:line | Effect |
|---|---|
| `packages/runner/src/places.ts:299` (`r.cwd.startsWith(r.folder + "/")` before `markDucterFolder`) | VERIFIED: the Ducter folder held only `worktrees`, no marker; D514's tidy (`worktreesRootOf`) and the folder's identity depend on it |
| `packages/protocol/src/repos.ts:176` (`within`), `:220` (`!given.startsWith("/")`) | browse/add folder refuses every Windows path |
| `packages/protocol/src/which.ts:17` (`resolveArgv`: a path is "anything with a `/`") | `C:\…\claude.exe` is looked up on PATH as a name; works by luck (`Bun.which` returns null, the argv is kept) |
| `packages/core/src/worker-mem.ts:190, :196` (`startsWith(tools + "/")`) | Ducter's own nmem never recognised |
| `packages/runner/src/workbench.ts:630` (`!a.path.startsWith("/")` → `outside`) | the workbench refuses every file |
| `packages/protocol/src/checks.ts:81, :187`, `packages/protocol/src/media.ts:533–540` | path rules and media paths refuse or misjudge `C:\` |
| `~/` only (never `~\`): `places.ts:21`, `protocol/src/folder-info.ts:23`, `worker-host.ts:281`, `checks-run.ts:97`, `protocol/src/ducter-folder.ts:80`, `repos.ts:190, :219` | minor: a typed `~\x` is not expanded |
| `packages/cli/src/remote.ts:382` (`selfCommand`: `new URL(import.meta.url).pathname`) | VERIFIED shape: `/C:/Users/…/main.ts` (from source only; the compiled binary uses `process.execPath`) |

**D. Kill trees and signals.** VERIFIED: `p.kill()` on a `cmd /c ping …` ended `cmd` (Bun reports
`signalCode: "SIGTERM"`) and **left `PING.EXE` running**; `taskkill /T /F /PID <pid>` ended both.
Windows has no process groups or signals; every timeout kill in Ducter is a bare `p.kill()` that
orphans grandchildren: `checks-run.ts:77` (a check's `bun test` keeps running), `clone.ts:72`,
`folder-move.ts:37`, `runner/src/mem-steps.ts:36`, `workbench.ts:378`, `browser.ts:385`,
`git-login.ts:49`, `oar.ts:600`, `core/src/oo-link.ts:81` (`SIGKILL`). Harness sessions themselves
are started and stopped by OAR; OAR lists `claude, codex, pi, pi-durable, dsh, qwen, qoder,
antigravity, opencode` as **verified on win32** in its CI (`@botiverse/oar/dist/platforms.js`;
DOCUMENTED, OAR's own claim, not checked here), so a stopped task leaving an orphaned `claude.exe`
is the live check's job (§6).

**E. POSIX tools that aren't there.**

| File:line | Tool | On Windows |
|---|---|---|
| `places.ts:341` (`gitRunning`, D415 stale-lock rule) | `pgrep -x git` | spawn throws → `true` ("a git is running"): a stale `index.lock` is never cleared. Safe, but the busy card never clears |
| `runner/src/integrate.ts:257` (`sizeOnDisk`) | `du -sk` | `undefined` (sizes missing) |
| `workbench.ts:418, :489` | `lsof` | the preview's port and cwd detection find nothing |
| `runner/src/folder.ts:222` `/sbin/mount`, `:261` `/usr/bin/xattr`, `:351–356` `cp -c/-a/-R` | | folder snapshot (undo) copy fails; mount/xattr probes return nothing |
| `core/src/agent-setup.ts:254, :329`, `worker-mem.ts:297`, `core/src/update.ts:227` | `tar -xzf` | works: System32's bsdtar (VERIFIED `tar --version`) |
| `core/src/gh-install.ts:134` | `unzip` | missing; `tar -xf` reads zip too (bsdtar; INFERRED) |
| `core/src/memory-watch.ts` (reads `/proc`), `protocol/src/resources.ts:110` (`vm_stat`) | | degrade to nothing (the join still worked) |

**F. Files and links.** Mode bits are no-ops (above); the 0o600 key files stay private only through
the profile folder's ACL (acceptable for phase 1, say so in the design). `worker-mem.ts:212`
(`symlinkSync` for D386's preferred nmem) fails unelevated without Developer Mode (caught; Ducter's
own steps use the path). `runner/src/folder.ts:496` restores symlinks the same way. Use a junction or
a copy on win32.

**G. Agent installs Ducter does itself.** `agent-setup.ts:54–57` (`NODE_RELEASE.assets`: darwin and
linux only) makes `installable` false on win32 (`:750`), so the lend sheet's 装上 / Install would
offer nothing: graceful, but phase 1 has to show the person's own install line instead. Codex's
pinned install is `sh -c "curl … install.sh | sh"` (`protocol/src/harness-facts.ts:615`): POSIX
only. `cli/src/doctor.ts:103–111` prints POSIX fixes on Windows (VERIFIED: `"fix": "curl -fsSL
https://claude.ai/install.sh | bash"` and `/bin/bash -c "$(curl …cua…)"`).

**H. Staying up, update, uninstall.** `remote.ts:512` (Linux only), `core/src/update.ts:95–103`
(no win32 asset or swap), `update.ts:270–295` (`swapIn` renames the new binary over the running one:
EPERM on Windows, VERIFIED), `cli/src/uninstall.ts:130, :432` (LaunchAgent / systemd only).

**I. The plugin sandbox.** `core/src/imports/sandbox.ts:94–97` already returns
`unsupported_platform` off macOS and Linux and fails closed. It runs on the **home** (importers,
(private research, 2026-11-28)/248), never on a worker, so it costs phase 1 nothing. A Windows **home** would have no
importers until an AppContainer or Windows Sandbox design exists (none is proposed here).

### 1.4 Staying up on Windows: the options, least privilege first

The worker must run as the person (their agents' sign-ins live in `%USERPROFILE%`), start at
logon, restart when it dies, and show no console window.

| Option | Privilege | Restart on failure | Window | Verdict |
|---|---|---|---|---|
| **Per-user Scheduled Task**, logon trigger for that user, `LeastPrivilege`, interactive token, registered from XML (`schtasks /Create /XML`) | none needed when the task runs as the registering user without "highest" (DOCUMENTED: Microsoft "Security contexts for tasks": a non-administrator registering a task under their own account needs no password; INFERRED that it holds for a logon trigger scoped to that user: the cited failures were tasks as SYSTEM or `RunLevel Highest`) | yes (`RestartOnFailure`, count and interval in the XML) | the action is `conhost.exe --headless "<ducter.exe>" worker …` (VERIFIED `--headless` runs it); or build a GUI-subsystem copy | **Recommended** |
| HKCU `…\CurrentVersion\Run` value | none (DOCUMENTED) | **no**: needs a supervisor loop inside Ducter | same `conhost --headless` trick | fallback, if the task is refused for a standard user in the live check |
| Windows service (`sc create`, NSSM, WinSW) | Administrator to install; runs as LocalSystem unless given a password | yes | none | **rejected**: needs admin, and as SYSTEM it can't see the person's agents, sign-ins or repos without storing their password |
| Startup-folder shortcut | none | no | needs the same trick | no better than the Run key |

A task's action can't set environment variables, so the worker needs flags for what the LaunchAgent
passes as env today (`DUCTER_DATA_DIR`, `DUCTER_SUPERVISOR`, the log file): `--data-dir` exists;
add `--supervisor task` and `--log <file>`.

Also worth knowing: `Get-ExecutionPolicy -List` there is `LocalMachine AllSigned`, `CurrentUser
RemoteSigned` (VERIFIED). A downloaded `.ps1` **file** would need a signature; the
`irm … | iex` / `[scriptblock]::Create(irm …)` form runs as a string and is what Claude Code, Bun and
pi all use (DOCUMENTED, their install pages). Ducter's installer must be used that way.

### 1.5 Each agent on native Windows

| Agent | Install on native Windows | Shell its tools use | Notes | Tag |
|---|---|---|---|---|
| Claude Code | `irm https://claude.ai/install.ps1 \| iex` (no admin) → `%USERPROFILE%\.local\bin\claude.exe`; or `winget install Anthropic.ClaudeCode`; or `npm install -g @anthropic-ai/claude-code` (win32-x64, win32-arm64 binaries) | Git Bash when Git for Windows is installed (`CLAUDE_CODE_GIT_BASH_PATH` if not found), else its PowerShell tool | native: no sandboxing; native installs self-update; signed "Anthropic, PBC" | DOCUMENTED (code.claude.com/docs/en/setup, read 2026-11-29) |
| Codex | `npm install -g @openai/codex` (Ducter's npm pin, `harness-facts.ts:607`; its `install.sh` pin at :615 is POSIX only) | PowerShell, with a Windows sandbox: `mxc` (Windows 11 24H2 26100.9278 / 25H2 26200.9278 or later, no admin), else `elevated` (admin-approved setup) or `unelevated` | this machine is 26200.9457, so `mxc` should be available (INFERRED from the build number) | DOCUMENTED (learn.chatgpt.com/docs/windows/windows-sandbox, read 2026-11-29) |
| pi | `powershell -c "irm https://pi.dev/install.ps1 \| iex"` or npm (`@earendil-works/pi-coding-agent`, Node 22.19+) | Git Bash (`shellPath`, `%ProgramFiles%\Git\bin\bash.exe`, …), explicitly **not** System32's WSL `bash.exe`; an optional `powershell` tool | | DOCUMENTED (`node_modules/@earendil-works/pi-coding-agent/README.md:31–43`, `docs/windows.md`) |
| OAR (all three) | finds `claude.exe` under `.local\bin` on win32 (`runtimes/claude/installation.js:14–15`), Codex candidates on win32 (`runtimes/codex/installation-candidates.js:38`) | | verified-platform table lists win32 for claude, codex, pi, dsh | DOCUMENTED (OAR's own CI claim) |

**Git for Windows is the one prerequisite** worth asking for up front: Ducter's worktrees, Claude
Code's and pi's Bash tool all use it. It is `winget install --id Git.Git -e` (DOCUMENTED, winget).

### 1.6 Native Windows or WSL2 first?

**Recommendation: native Windows**, with WSL2 written down as the way that works today.

- The person's ask is "dispatch heavy tasks to a Windows machine's **repos and toolchains**". In
  WSL2 the repos under `C:\` are reached through `/mnt/c` (the 9P bridge; slow for git and
  `node_modules`; INFERRED from Microsoft's WSL guidance to keep files in the Linux filesystem), and
  the Windows toolchains (MSVC, .NET, PowerShell modules) aren't there. Native reaches both.
- Native costs a bounded set of fixes (§1.3 A–H: about 20 call sites through one small helper
  module, a Scheduled Task, an installer and a release job). The transport, pairing and git already
  work (§1.2).
- **WSL2 works now with no code change** (INFERRED, not run end to end here): this machine's Ubuntu
  has `systemd=true` in `/etc/wsl.conf` and `systemctl --user is-system-running` → `running`
  (VERIFIED), so the existing line (`curl … | sh -s -- worker …`) inside WSL installs the Linux
  bundle and a user unit. Its catch: `Linger=no` (VERIFIED) and WSL stops the VM once nothing runs in
  it (DOCUMENTED, WSL `vmIdleTimeout`/instance idle shutdown), so the worker is away until someone
  opens WSL; `loginctl enable-linger` plus a Windows logon task that runs `wsl -d <distro> --exec
  true` would keep it up.

The tradeoff: native is the right product (one Ducter that sees the person's Windows), at the cost
of a phase of work and a new platform to keep green; WSL2 is zero work but is a Linux worker that
happens to live on Windows, slow on Windows repos and asleep by default.

---

## 2. Ctrl key hints off a Mac (web client)

**The keys already work with Ctrl.** Every handler takes `e.metaKey || e.ctrlKey`
(`wide.ts:165`, `keymap.tsx:54`, `settings-more.tsx:216`, `onhand.tsx:1308, :1359, :1535`,
`partners.tsx:378`, `palette.tsx:304–305`, `fileview.tsx:487–489`, `workbench.tsx:213, :961`,
`composer.tsx:110`, `newtask.tsx:139, :512`, `handover.tsx:992, :1574`, `past-preview.tsx:273`,
`conv-follow.tsx:134`, `apps.tsx:543`). Only the **drawn hints** say ⌘. Where they are (code and
i18n, comments excluded):

- `keymap.tsx:19–47` (键盘 / Keyboard's whole table: ⌘K ⌘N ⌘1 ⌘2 ⌘3 ⌘Y ⌘, ⌥⌘1–⌥⌘4 ⌃1–⌃9 ⌘/
  ⌘⇧D ⌃N ⌃P ⌘⇧[ ⌘⇧] ⌥⌘B ⌘enter ⇧⌘enter), `keymap.tsx:119, :127` (tooltips ⌘⇧[ ⌘⇧]).
- `palette.tsx:143–152, :163, :567, :569` (Find anything's go rows and acts).
- `views.tsx:1946`, `board.tsx:46, :155` (⌘N, ⌘2 in tooltips).
- `workbench.tsx:318, :404, :516` (⌥⌘B).
- `onhand-list.tsx:301, :311` (⌘A, ⌘K).
- `past-preview.tsx:339` (`about="⌘ Enter"`).
- `newtask.tsx:628` (a drawn `⌘` beside a chevron).
- i18n strings: `i18n-settings.ts:33, :37, :68, :72` (⌘⇧D), `i18n-onhand.ts:234, :484`
  (⌘ 退格 / ⌘ Delete), `i18n-starts.ts:49–50, :220–221` (⌘⏎, ⇧⌘⏎), `i18n-handover.ts:100, :301`
  (⌘ 回车 / ⌘ Return).
- Already right, but ad hoc: `fileview.tsx:616, :626` (`/Mac|iPhone|iPad/.test(navigator.platform
  || navigator.userAgent) ? "⌘F" : "Ctrl+F"`).

**Detection.** `navigator.userAgentData?.platform` where it exists (Chromium: "macOS", "Windows",
"Linux", "Android"), else `navigator.platform` ("MacIntel", "Win32", "Linux x86_64"); Apple is
`/^(mac|iphone|ipad|ipod)/i`, plus the iPadOS case the code already knows (`MacIntel` with
`maxTouchPoints > 1`, `apps.tsx:692`, `nav.ts:131`): an iPad with a keyboard uses ⌘. The Mac app's
WKWebView reports Mac; the Android app's WebView reports Linux/Android → Ctrl. (DOCUMENTED: MDN
`NavigatorUAData.platform`, `Navigator.platform`; `navigator.platform` is deprecated but present in
every engine.)

**Off a Mac the hint is words, not glyphs:** `Ctrl+K`, `Ctrl+Shift+D`, `Alt` for ⌥, `Enter`,
`Backspace` (the Windows and Linux convention; INFERRED from those platforms' own menus).

**Two real conflicts to decide, not just relabel:**
1. `onhand.tsx:1296` (`nthKey`, ⌃1–⌃9 open the nth task) fires on `ctrlKey && !metaKey`; off a Mac,
   Ctrl+1/Ctrl+2 is also the Mac's ⌘1/⌘2 (`onhand.tsx:1364` steps the board's Overview/List) and
   the browser's own tab switch. Proposed default: off a Mac the nth-task keys are **Alt+1–Alt+9**
   and the hint says so.
2. ⌥⌘1–⌥⌘4 (`partners.tsx:378`) off a Mac is Ctrl+Alt+digit, which is **AltGr** on many European
   layouts and types a character (INFERRED). Proposed default: Ctrl+Shift+1–4 off a Mac, or no key.

The app-level ⌘N/⌘1/⌘2/⌘3/⌘, reach the page through the native menus (`main.tsx:407`
`ducterCommand`); in a plain browser on Windows, Ctrl+N/Ctrl+T/Ctrl+W are taken by the browser and
can't be prevented (DOCUMENTED, Chromium's reserved shortcuts), so those hints should only show
where the keys reach the page (the installed app window), not in a browser tab.

---

## 3. Phase 2 and 3 sizing

### 3.1 The native Windows desktop (`apps/desktop` on MyGo)

**MyGo targets Windows** (DOCUMENTED: `github.com/egoist/mygo@v0.10.0/README.md`: "Pure Go, no cgo:
build for every desktop from any machine"; WebView2 on Windows; 68 `*_windows*.go` files in the
module).

**Compile, VERIFIED:** `GOOS=windows GOARCH=amd64 CGO_ENABLED=0 go build .` in `apps/desktop` fails
in only two packages on the first pass: `internal/imessage/host.go:39` (`syscall.Stat_t`),
`internal/update/asks.go:236` (`syscall.Kill`), `internal/update/update.go:721` (`Setpgid`), `:802`
(`syscall.Access`), `:843–844` (`syscall.Stat_t`); then `internal/local/jobs.go:52, :208, :213`
(`Setpgid`, `syscall.Kill(-pid)`). With those eight lines stubbed in a scratch copy, the whole app
**links**: a 62.7 MB `ducter-desktop.exe`. Whether it draws a window was not tried (no foreground UI
on someone's machine).

**What is macOS-only at run time** (INFERRED from the code; sizes are `wc -l` of the package):

| Piece | Lines | On Windows |
|---|---|---|
| `internal/imessage` (chat.db, AppleScript, D277) | 2,855 | off; no Windows equivalent |
| `internal/macax` (status item, `statusitem_other.go` exists) | small | a tray icon through MyGo's Windows backend, or none |
| `internal/voice/system_darwin.go` (Speech, D305) | 441 of 1,798 | Windows `SpeechRecognizer`/SAPI later; off at first |
| `internal/local` (the home as a LaunchAgent `co.nowledge.ducter.agent`, the worker LaunchAgent, BTM, `/bin/bash -c` jobs, editors) | 3,203 | the biggest piece: the same Scheduled Task as the worker for the home, `cmd`/Git Bash jobs, `taskkill /T` |
| `internal/update` (bundle swap by `/bin/sh` script, launchctl, notarisation check in `verify.go`) | 2,637 | rewrite: an MSIX or a zip with rename-away swap (§1.2), Authenticode instead of notarisation |
| `internal/appdock`, `media/pdf_darwin.go`, `flush_darwin.go` | small | stubs exist for most |
| Code signing | | an Authenticode certificate (OV/EV or Azure Trusted Signing) so SmartScreen doesn't block a browser download (DOCUMENTED, Microsoft SmartScreen reputation) |

The desktop app on a Mac **runs the home locally**. A Windows desktop therefore means a **Windows
home** too: the web home started from source and paired a worker (VERIFIED, §1.2), but the home's
own POSIX spots (the systemd/launchd paths in `domain.ts`, `anywhere.ts`, `tailscale.ts`,
`uninstall.ts`, `cloudflared` kill by `ps`, the importer sandbox) are a second list as long as §1.3.

**Two ways to size it:**
- **2a, a Windows client of a home elsewhere** (`internal/remote` already exists, 1,434 lines):
  the app, no local home, no LaunchAgents. About **2–3 weeks** for one person: build tags for the
  eight compile spots, the platform pieces off, Windows chrome (title bar, DPI, fonts, Segoe/CJK
  fallback), tray, update, signing, and the UI bar's full checklist on Windows (INFERRED estimate).
- **2b, the full app with a local home**: 2a plus the home's POSIX list and the home as a task:
  **another 3–4 weeks** (INFERRED).

### 3.2 用电脑 / Use the computer on Windows

`design/computer-use.md:23` says Macs only, Windows shows the D199 ghost 以后会有; `:136` and
`design/todo.md:3124` keep "Linux and Windows desktops (cua-driver runs there)" as the trigger.
cua-driver describes itself as driving native apps on macOS, Windows and Linux (DOCUMENTED, the
cua-driver skill's own description; not run on Windows here). Ducter's side is Mac-shaped:
`core/src/computer/driver.ts:10` (`/Applications/CuaDriver.app/Contents/MacOS/cua-driver`), the
macOS permission switches flow, and doctor's `/bin/bash` install line. What blocks it: (1) a worker
on Windows (phase 1) — the computer is a worker's ability; (2) cua-driver's Windows install and its
tool set compared with the eleven Ducter uses (`computer-use.md:70`), which needs its own research
report; (3) Windows has no Accessibility/Screen Recording switches, so the "two switches once" flow
becomes "nothing to switch, or UAC for elevated apps" (INFERRED). Size: a research spike (2–3 days),
then about **1–2 weeks** if cua-driver's Windows build covers the eleven tools (INFERRED).

---

## 4. Implications for Ducter

1. **Windows as a worker is a short, well-bounded phase.** The binary cross-compiles from the
   existing ubuntu release job, joins a home and checks out worktrees today. The work is making the
   environment honest: case-insensitive env names and a real PATH delimiter (the one blocker that
   would make every task fail), `\` paths, tree kills, a few missing tools, a Scheduled Task, an
   installer, a release asset.
2. **One small platform module with an injectable `platform`** beats sprinkling `process.platform`:
   every fix above is a pure function of `(env, platform)`, testable on macOS/Linux CI. Three call
   sites already reinvent it (`checks-run.ts:68`, `fileview.tsx:616`, `connections.ts:246`).
3. **D102's allowlists need a Windows half**, not a looser rule: the same principle (pass only what
   a program needs) with Windows' own basics (`Path`, `PATHEXT`, `SystemRoot`, `ComSpec`,
   `USERPROFILE`, `APPDATA`, …), matched case-insensitively there.
4. **Least privilege holds on Windows**: a per-user logon task with `LeastPrivilege`, never a
   service. Whether a standard (non-admin) user can register it is the one fact still to see live.
5. **Git for Windows becomes a stated requirement** of a Windows worker (worktrees, Claude Code's
   and pi's Bash tool), checked by doctor with its winget line.
6. **The add-a-computer flow gets a third kind**, 一台 Windows 电脑 / A Windows PC, with a PowerShell
   line; it goes through the change loop (a new user-facing name, a Dn) and the UI bar on the web and
   the Mac.
7. **Ctrl hints are small but not just a relabel**: two keys collide off a Mac and need a call.
8. **A Windows desktop is a different size**: 2–3 weeks as a client, double that with a local home;
   it is not needed for the issue's near-term ask.

---

## 5. Build brief: phase 1 (Windows x64 as a worker)

For the builder. Work in a fresh worktree from `main`; stage explicit paths; run only typecheck and
the touched tests locally (full suites run in CI on the draft PR). Before step 1, run the change loop
for the visible parts (the new lend kind, the PowerShell line, doctor's Windows fixes, the docs):
add a `D-PENDING` entry to `design/decisions.md` ("Windows x64 as a worker: native, Git for Windows
required, a per-user logon task, the PowerShell line; WSL2 documented as the other way"), and in the
same change update `design/where.md` (the flow's "What kind of computer?" and "The line"),
`design/system.md` "Workers", `design/build-and-run.md` (the commands), `design/scenarios.md`, the
glossary in `design/product-model.md` for 一台 Windows 电脑 / A Windows PC, and `docs/faq.md:108`
("Windows isn't supported" → a Windows PC can do tasks for your Ducter; the app is Mac only).

### Step 1. The platform module (new): `packages/protocol/src/os-env.ts`

Pure functions, each taking `platform: NodeJS.Platform = process.platform`:
- `delimiterOf(platform)` → `";"` on win32, else `":"`.
- `envKey(env, name, platform)` → the key as it is in `env` (`"Path"` for `"PATH"` on win32,
  case-insensitive), or `name`.
- `envGet(env, name, platform)`; `envSet(env, name, value, platform)` that deletes every
  case-variant of `name` first on win32 (never both `Path` and `PATH` in one block).
- `pathDirs(env, platform)` / `withPathDirs(env, dirs, platform)`: split and join with the right
  delimiter, dedupe case-insensitively on win32, keep order.
- `isAbs(p, platform)` (`path.win32.isAbsolute` / `path.posix.isAbsolute`); `isInside(child,
  parent, platform)` via `path.win32|posix.relative` (no `"/"` string compare).
- `expandTilde(p, home, platform)`: `~`, `~/x`, and on win32 `~\x`.
- `WINDOWS_BASICS`: `Path PATHEXT SystemRoot SystemDrive windir ComSpec USERPROFILE HOMEDRIVE
  HOMEPATH APPDATA LOCALAPPDATA ProgramData ProgramFiles ProgramFiles(x86) ProgramW6432
  CommonProgramFiles CommonProgramFiles(x86) CommonProgramW6432 PUBLIC ALLUSERSPROFILE USERNAME
  USERDOMAIN COMPUTERNAME OS PROCESSOR_ARCHITECTURE NUMBER_OF_PROCESSORS TEMP TMP PSModulePath`.
- `nameIn(set, name, platform)`: exact on POSIX, case-insensitive on win32.

Test `packages/protocol/src/os-env.test.ts` (runs on any OS by passing `"win32"`): a `{ Path:
"C:\\A;C:\\B" }` env keeps `C:\A`, gains `C:\Users\u\.local\bin` joined with `;`, never contains
`:C:`; `envSet` leaves one key; `isAbs("C:\\x","win32")`, `isInside("C:\\d\\ducter\\worktrees\\r",
"C:\\d\\ducter","win32")`; POSIX behaviour unchanged.

### Step 2. The allowlists (blocker)

- `packages/runner/src/child-env.ts`: `allowedFor(harness, name, platform?)` accepts
  `WINDOWS_BASICS` and `BASE` through `nameIn` on win32; `childEnvironment`/`childEnvOverlay` take
  `platform` (default `process.platform`). Secrets stay out exactly as today.
- `packages/protocol/src/tool-env.ts`: the same for `toolEnv` (`BASICS`).
- `packages/protocol/src/checks-run.ts`: `checkEnv` keeps `WINDOWS_BASICS` on win32 and
  `realExec` reads the path through `envGet(env, "PATH")` (:73).
- Tests: extend `child-env` and `tool-env` tests with an inherited Windows env (`Path`,
  `SystemRoot`, `USERPROFILE`, `APPDATA`, `ComSpec`, `PATHEXT`, plus `ANTHROPIC_API_KEY`) and
  `platform: "win32"`: the basics stay, the key is dropped unless granted; and the linux case is
  byte-for-byte as before.

### Step 3. PATH

- `packages/core/src/agent-path.ts`: `agentPath`, `savedLoginPath`, `parseLoginPath`,
  `saveLoginPath` use `os-env` (`:95, :102, :123, :141, :147`); `captureLoginPath` returns
  `undefined` on win32 without spawning (never `bash -lic`: System32's `bash.exe` is WSL);
  `userAgentDirs` on win32 adds `%USERPROFILE%\.local\bin`, `%USERPROFILE%\.bun\bin`,
  `%APPDATA%\npm`, `%LOCALAPPDATA%\Programs\Ducter`, `%ProgramFiles%\Git\cmd`, `%ProgramFiles%\nodejs`
  and drops the Homebrew/linuxbrew/`/usr/local` ones; `widenAgentPath` writes through `envSet`.
- `packages/cli/src/main.ts:136`: leave `SHELL` alone on win32.
- `packages/cli/src/remote.ts:386–390` `servicePath(env, home, login, platform)`; `:382`
  `selfCommand` uses `fileURLToPath(import.meta.url)`.
- `packages/core/src/worker-mem.ts:190, :196, :200`, `packages/core/src/gh-install.ts:40–42`,
  `packages/core/src/agent-setup.ts:365, :531`, `packages/protocol/src/repos.ts:176, :187–191,
  :219–220`: `os-env` helpers (`DUCTER_FOLDER_ROOTS` split with the delimiter, `isAbs`,
  `expandTilde`).
- Test `agent-path.test.ts`: win32 env and home → `;`-joined, Ducter's dirs present as their own
  entries, the login-shell runner never called.

### Step 4. Paths

- `packages/runner/src/places.ts:299` → `isInside(r.cwd, r.folder)`; `:21` → `expandTilde`.
- `packages/protocol/src/which.ts:17` → a path is anything with `/` or `\` (or `isAbs`).
- `packages/runner/src/workbench.ts:630`, `packages/protocol/src/checks.ts:81, :187`,
  `packages/protocol/src/media.ts:533–540`, `packages/protocol/src/folder-info.ts:23`,
  `packages/runner/src/worker-host.ts:281`, `packages/protocol/src/checks-run.ts:97`,
  `packages/protocol/src/ducter-folder.ts:80` → `isAbs` / `expandTilde` / `isInside`.
- Test: a `places` test that the Ducter-folder marker is written for a win32-shaped pair (test
  `isInside` through the function the call site uses, with `path.win32`).

### Step 5. Tree kills

- New `killTree(p: { pid: number; kill(): void }, o?: { platform?, run? })` in
  `packages/protocol/src/which.ts` (beside `spawnNow`, so `spawn-guard.test.ts` keeps holding): on
  win32 it runs `["taskkill", "/T", "/F", "/PID", String(pid)]` (resolved with `whichNow`), else
  `p.kill()`.
- Use it at `packages/protocol/src/checks-run.ts:77`, `packages/protocol/src/clone.ts:72`,
  `packages/protocol/src/folder-move.ts:37`, `packages/runner/src/mem-steps.ts:36`,
  `packages/runner/src/workbench.ts:378`, `packages/runner/src/browser.ts:385`,
  `packages/protocol/src/git-login.ts:49`, `packages/runner/src/oar.ts:600`. Timeouts that read
  `p.signalCode` (`checks-run.ts:82`) must also treat "killed by us" as a timeout on win32 (track a
  flag; don't rely on the signal).
- Test: injected `platform: "win32"` and a fake `run` receives the taskkill argv; POSIX calls
  `kill()`.

### Step 6. Missing tools, win32 branches

- `places.ts:341` `gitRunning`: win32 `tasklist /FI "IMAGENAME eq git.exe" /FO CSV /NH`, true when a
  line names `git.exe`.
- `runner/src/integrate.ts:257` `sizeOnDisk`: win32 → a bounded JS walk (`readdirSync` + `lstat`),
  or `undefined`.
- `runner/src/workbench.ts:418, :489`: win32 returns nothing (preview ports undetected) and says so
  in one log line; a `netstat -ano -p tcp` reader is phase 1b.
- `runner/src/folder.ts:222, :261`: skip on win32; `:351–356`: win32 `fs.cpSync(folder, dst, {
  recursive: true, preserveTimestamps: true })`; `:496` restores a link as a junction for a folder
  or copies a file on win32.
- `core/src/worker-mem.ts:212`: win32 copies instead of linking.

### Step 7. git long paths

`packages/protocol/src/tool-env.ts` `gitEnv` on win32 appends `core.longpaths=true` through
`GIT_CONFIG_COUNT`/`GIT_CONFIG_KEY_n`/`GIT_CONFIG_VALUE_n` (continuing any count already set), and
`child-env.ts` adds the same for harness sessions on win32 (agents run git themselves). Test: the
three variables, an existing `GIT_CONFIG_COUNT=1` becomes 2.

### Step 8. Staying up: `ducter service install|status|uninstall --worker` on Windows

In `packages/cli/src/remote.ts`, `cmdService` gets a `platform === "win32" && o.worker` branch →
`cmdTaskWorker` (new, beside `cmdLaunchdWorker`):
- `taskXml({ exe, dataDir, user })` (pure): Task Scheduler 1.2 XML with a `LogonTrigger` whose
  `UserId` is `%USERDOMAIN%\%USERNAME%`, `Principal` `LogonType=InteractiveToken`,
  `RunLevel=LeastPrivilege`, `Settings`: `MultipleInstancesPolicy=IgnoreNew`,
  `DisallowStartIfOnBatteries=false`, `StopIfGoingOnBatteries=false`, `ExecutionTimeLimit=PT0S`,
  `RestartOnFailure` (`Interval PT1M`, `Count 999`), `Hidden=true`; `Exec` `Command`
  `%SystemRoot%\System32\conhost.exe`, `Arguments` `--headless "<exe>" worker --data-dir
  "<dataDir>" --supervisor task --log "<dataDir>\worker.log"`. Written as UTF-16LE with BOM (what
  `schtasks /XML` expects; INFERRED, confirm in the live check).
- install: `worker.json` must exist (as on the Mac); `schtasks /Create /TN "Ducter\Worker" /XML
  <file> /F`, then `schtasks /Run /TN "Ducter\Worker"`; status: `schtasks /Query /TN
  "Ducter\Worker" /FO LIST /V` (Status, Last Run Result); uninstall: `/End` then `/Delete /F`.
- `packages/cli/src/main.ts` / `args.ts`: hidden `--supervisor <name>` (sets
  `DUCTER_SUPERVISOR`) and `--log <file>` (stdout and stderr appended there); in
  `packages/cli/src/worker.ts`, a refused worker under `DUCTER_SUPERVISOR=task` exits 0 (as under
  launchd) so the task doesn't restart it.
- `cli/src/i18n.ts`: `service.win.*` lines (zh + en) for started, state, logs, joinFirst,
  removed; `service.linuxOnly` names Windows too.
- Test `remote.test.ts` (or the existing service test): `platform: "win32"`, a fake `host.run`
  records the schtasks argv; `taskXml` contains the trigger, `LeastPrivilege`, `RestartOnFailure`,
  `conhost.exe` and `--headless`, and no `HighestAvailable`.
- If the live check shows a standard user gets "Access is denied", step 8b: an HKCU `Run` value
  with the same command and a `--keep` parent loop in `worker.ts` that restarts the child after a
  non-zero exit with 10 s backoff. Don't build 8b unless the check says so.

### Step 9. doctor and agent lines on Windows

- `packages/cli/src/doctor.ts:103–111`: per platform. win32: Claude `irm
  https://claude.ai/install.ps1 | iex`; Codex `npm install -g @openai/codex`; pi `powershell -c
  "irm https://pi.dev/install.ps1 | iex"`; Bun `powershell -c "irm bun.sh/install.ps1 | iex"`;
  cua-driver: not offered; a **Git for Windows** check (`Bun.which("git")`, fix `winget install
  --id Git.Git -e`); the service check reads `schtasks /Query`.
- `packages/protocol/src/harness-facts.ts:615`: Codex's `pin` is npm on win32.
- `packages/core/src/agent-setup.ts`: keep `installable` false on win32 for phase 1 (no win32 Node
  asset); the lend sheet shows each agent's own line from doctor instead of 装上. (Phase 1b: add
  `node-v24.22.3-win-x64.zip` and npm's Windows prefix layout.)
- Test: `doctor` with `platform: "win32"` prints no `curl … | bash` line.

### Step 10. The release asset

- `scripts/install.sh`: `--windows DIR` builds `DUCTER_TARGET=bun-windows-x64` into
  `DIR/windows-x64/ducter.exe` (pass `--windows-title Ducter --windows-publisher "Nowledge"
  --windows-version <v>.0` through `packages/cli/build.sh`, which gets a `DUCTER_BUILD_FLAGS`
  passthrough).
- `.github/workflows/release.yml`: in the "Linux bundles" job (ubuntu), after the Linux build,
  `sh scripts/install.sh --windows "$RUNNER_TEMP/win"`, then `cd $RUNNER_TEMP/win/windows-x64 && zip
  -q "$RUNNER_TEMP/upload/ducter-$VERSION-windows-x64.zip" ducter.exe`. The checksums step already
  covers everything in the upload folder (check it does).
- `scripts/install-sh.test.ts`: the asset name `ducter-<v>-windows-x64.zip` appears in
  release.yml and in `install.ps1`.
- Windows on ARM: x64 runs under emulation; no arm64 asset in phase 1.

### Step 11. The installer and the line

- New `apps/site/public/install.ps1` (Windows PowerShell 5.1 compatible, no admin): args `worker
  <address> --code <code> [--name <n>]`, `DUCTER_VERSION`; resolves the latest release from
  `https://api.github.com/repos/wey-gu/ducter/releases/latest`; downloads the zip and
  `SHA256SUMS.txt`; `Get-FileHash -Algorithm SHA256` must match; `Expand-Archive` into
  `%LOCALAPPDATA%\Programs\Ducter\`; adds that folder to the **user** Path
  (`[Environment]::SetEnvironmentVariable("Path", …, "User")`, once); says plainly when Git for
  Windows is missing (with the winget line) and stops; then runs `ducter worker <address> --code
  <code> --service`. Safe to run twice (same version kept, a working join kept), like
  `install.sh`.
- `packages/core/src/lend.ts`: `lendLine(address, code, os = "posix")`, with `"windows"` →
  `& ([scriptblock]::Create((irm https://ducter.ai/install.ps1))) worker <address> --code <code>`;
  `lendCheck` for Windows → `curl.exe -sS -m 10 <address>/health` (`curl` alone is
  `Invoke-WebRequest` in Windows PowerShell 5.1).
- `packages/protocol/src/index.ts:3948` `LendFrame`: add `lineWindows?` and `checkWindows?`
  (mirror in `apps/desktop/internal/protocol`).
- `apps/web/src/lend-view.ts:8` `LendKind` gains `"windows"`, `:86` `arrived()` maps `win32` →
  `"windows"`; `apps/web/src/lend.tsx` and `i18n-lend.ts` (zh + en) add the third kind, 一台 Windows
  电脑 / A Windows PC, with the line, Copy, and "needs Git for Windows"; the Mac app's lend view the
  same. **Load `.claude/skills/ducter-ui/SKILL.md` first**: shared controls only, both themes, both
  languages, 320–1400, shots to `.shots/win270/` for the lead.
- Tests: `lend.test.ts` for both lines; `lend-view` test that a win32 hello arrives as `windows`.

### Step 12. Docs

`docs/faq.md:108`, a short `docs/` section "Add a Windows PC" in the user's words (Git for Windows,
the line, where it runs, how to stop it: `ducter service uninstall --worker`), and the WSL2 way as
the alternative. No decision numbers in `docs/`.

### Live Windows check (the builder runs it; nothing here needs a sign-in)

Machine: `ssh -o RemoteCommand=none -o RequestTTY=no -J haswell WeyGu@10.1.1.155`; the jump often
answers "Connection closed by UNKNOWN port 65535": retry after a few seconds. Run PowerShell as a
file (`scp` a `.ps1` into `C:\Users\WeyGu\ducter-dev\` and run `powershell -NoProfile
-ExecutionPolicy Bypass -File C:\Users\WeyGu\ducter-dev\x.ps1`); inline `-Command` breaks on `|`
and quotes through cmd. Pipe the output through `LC_ALL=C` tools (it carries UTF-8 Chinese).
Bun 1.4.4 and a clone are already at `C:\Users\WeyGu\.bun\bin\bun.exe` and
`C:\Users\WeyGu\ducter-dev\repo` (pull your branch there: `git -C … fetch origin <branch> && git -C …
checkout FETCH_HEAD`).

1. On the Mac: `DUCTER_TARGET=bun-windows-x64 sh packages/cli/build.sh "$SCRATCH/ducter.exe"`;
   `scp` it to `C:/Users/WeyGu/ducter-dev/xducter.exe`.
2. On Windows (one `.ps1`): start a scratch home from the branch's source
   (`Start-Process $bun -ArgumentList "…\repo\packages\cli\src\main.ts","up","--headless",
   "--no-desktop","--port","7791","--data-dir","…\home" -WindowStyle Hidden -PassThru`, wait for
   `http://127.0.0.1:7791/health`), `… main.ts pair --json --port 7791 --data-dir …\home`, then
   `xducter.exe worker http://127.0.0.1:7791 --code <code> --name win-check --data-dir …\worker`.
   Pass: `main.ts devices --json --port 7791 --data-dir …\home` shows `win-check`,
   `platform: "win32-x64"`, awake.
3. Env: `bun -e` importing `childEnvironment("claude-code", {})` prints keys including `Path`,
   `SystemRoot`, `USERPROFILE`, `APPDATA`, `ComSpec`; `agentPath(...)` split on `;` has every
   Ducter dir as its own entry.
4. Worktree and marker: the probe in this report's appendix B passes, the Ducter folder holds its
   marker, and `git status` in a 300+ character path inside the worktree prints no "could not open".
5. Tree kill: `bun -e` spawning `cmd /c ping -n 40 127.0.0.1` through the code path that times out
   (e.g. `runCheck` with a 1 s timeout on `ping`), then `tasklist /FI "IMAGENAME eq PING.EXE"`
   shows nothing.
6. Service: `xducter.exe service install --worker --data-dir …\worker`, then `schtasks /Query /TN
   "Ducter\Worker" /FO LIST /V` → Running; `Stop-Process` the worker's `ducter.exe`; within 90 s it
   is running again and `devices` shows it awake; `service uninstall --worker` removes the task.
   Note the SSH session is **elevated**: also register from a **standard user** (ask the author or
   the issue's reporter, appendix C) before calling the task the answer; if refused, do step 8b.
7. Clean up: `taskkill /T /F` every process started, `schtasks /Delete /TN "Ducter\Worker" /F`,
   leave `ducter-dev` in place. Never touch `~/.ducter`, port 7777, `~/.claude`, `~/.codex`,
   `~/.nowledge-mem` or `~/.dsh` on the Mac.
8. A real task (needs a signed-in agent, so **not** the builder): the issue's reporter, with Claude
   Code installed natively, adds the PC from the lend sheet and runs one task in a Windows repo; it
   ends with a branch, the report comes back, and after 停下 / Stop no `claude.exe` is left in
   `tasklist`.

---

## 6. Summary

- **Native Windows is the right first path, and close.** A cross-compiled `ducter.exe` (145 MB,
  from this Mac) joined a home and showed as an awake `win32-x64` worker; the runner made a git
  worktree; Bun runs `.cmd` shims and Git's `sh`.
- **The blocker is the environment**: D102's allowlists match `PATH`/`SYSTEMROOT` case-sensitively
  and drop Windows' `Path`, `SystemRoot`, `USERPROFILE`, `APPDATA` (VERIFIED: a Claude child keeps
  six variables), and `agentPath` glues Ducter's dirs with `:` (VERIFIED). Then `/`-only paths, kills
  that orphan grandchildren (VERIFIED), missing `pgrep`/`du`/`lsof`/`cp`, git over 260 characters
  (VERIFIED), and the login-shell capture that would hit WSL's `bash.exe` (VERIFIED).
- **Staying up**: a per-user logon Scheduled Task with `LeastPrivilege`, `RestartOnFailure` and
  `conhost --headless`; never a service. A standard user's registration is still to be seen live.
- **Agents**: Claude Code, Codex and pi all install natively without admin; Git for Windows is the
  one prerequisite.
- **Ctrl hints**: about 50 drawn hints in 13 files; detection by `userAgentData.platform` then
  `navigator.platform`; two key collisions need a call.
- **Desktop**: `apps/desktop` links for Windows with eight stubbed lines; as a client of a home
  elsewhere about 2–3 weeks, with a local home about double. 用电脑 on Windows waits on phase 1 and a
  cua-driver spike.

---

## Appendix A. The probes (kept in the session scratchpad, not in git)

`probe.ts` (spawn, which, kill tree, signals, fs, rename, long path), `wt.ts` (runner
`planPlace`/`provisionPlace`), `env.ts`/`env2.ts` (`gitEnv`, `childEnvironment`), `p7.ps1` (home +
worker join). Their outputs are quoted above.

## Appendix B. The worktree probe (for live check step 4)

```ts
import { planPlace, provisionPlace } from "../repo/packages/runner/src/places.ts";
import { mkdirSync, rmSync, writeFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
const base = "C:\\Users\\WeyGu\\ducter-dev\\wt";
rmSync(base, { recursive: true, force: true });
const repo = join(base, "my-repo"); mkdirSync(repo, { recursive: true });
const g = (a: string[], cwd = repo) => Bun.spawnSync(["git", ...a], { cwd });
g(["init", "-q", "-b", "main"]); writeFileSync(join(repo, "a.txt"), "hello\n"); g(["add", "a.txt"]);
g(["-c", "user.email=x@example.invalid", "-c", "user.name=x", "commit", "-qm", "one"]);
const r = await planPlace({ kind: "repo", device: "local", repoPath: repo }, "t_probe1", "A probe task", join(base, "data"));
await provisionPlace(r);
console.log(r.cwd, readdirSync(r.folder!));
```

## Appendix C. Draft message to the issue's author (not posted)

> Thanks again for opening this, and for offering to test. Here's where Windows stands.
>
> We're doing your near-term ask first: a Windows PC as a computer that does tasks for a Ducter
> running on your Mac or a Linux server. It will be native Windows, not WSL, so tasks work in your
> Windows repos with your Windows toolchains. You'll need Git for Windows (`winget install --id
> Git.Git -e`) and at least one agent installed the normal way (for Claude Code: `irm
> https://claude.ai/install.ps1 | iex`).
>
> Once the first build is out, you'd add the PC from 你的设备 / Your devices › Add a device › A
> Windows PC. That gives you one PowerShell line to paste on the PC, and the PC then shows up in
> Ducter by its name. It runs as you (no administrator), starts when you log in, and comes back if it
> stops. `ducter service uninstall --worker` removes it.
>
> When it's ready, could you try three things and tell us what happened? (1) Paste the line in a
> normal, non-administrator PowerShell window, and send us any error. (2) Run one real task in one of
> your Windows repos, then stop a second task halfway, and check Task Manager for a leftover
> `claude.exe` or `node.exe`. (3) Sign out and back in, and see whether the PC shows as awake again.
> Logs are in `%USERPROFILE%\.ducter\worker.log`.
>
> The `Ctrl` key hints in the web client come next. A native Windows app is further out.
>
> If you'd like to start sooner: a worker inside WSL2 should already work with today's Linux line,
> as long as systemd is on in WSL. It's slower on files under `C:\`, though, and it sleeps when WSL
> isn't running.

Sources (web, read 2026-11-29): [Claude Code setup](https://code.claude.com/docs/en/setup),
[Codex on Windows](https://learn.chatgpt.com/docs/windows/windows-sandbox),
[Task Scheduler security contexts](https://learn.microsoft.com/en-us/windows/win32/TaskSchd/security-contexts-for-running-tasks),
[Task Scheduler access denied](https://learn.microsoft.com/en-us/troubleshoot/windows-server/system-management-components/troubleshooting-task-scheduler-access-denied-error).
