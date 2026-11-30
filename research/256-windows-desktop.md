# 256: Windows, part two (issue #270): the logon task proven as far as it can be off the machine, and how far the desktop app is from Windows

2026-11-30. Follows `research/250-windows.md` (phase 1, D684, D690). Claims are tagged VERIFIED (run
here or on the live Windows check), DOCUMENTED (a source says so) or INFERRED (reasoned, not run).

## 0. Where #270 stands

| Asked | State |
|---|---|
| A Windows PC as a worker (native or WSL2) | **Shipped** 0.1.107–0.1.109 (D684): native x64 worker, the PowerShell line, per-user logon task with Run-key fallback; self-update since 0.1.109 (D690, live 0.1.112 → 0.1.113) |
| Ctrl/Alt key hints off a Mac in the web client | **Shipped** with D684 |
| The worker restarting through the logon task, on a desktop someone uses | **Not proven live** (the test laptop's console session was frozen); owed to the reporter |
| A Windows desktop build of `apps/desktop` | **Not built**; this report sizes it (§2) |
| Use the computer on Windows (cua-driver) | Not started; out of scope here |

## 1. The logon task, proven off the machine

What can be checked without a Windows desktop is the task definition Ducter registers and what Task
Scheduler documents it will do with it. The generated XML and the `schtasks` argv are covered by
`packages/cli/test/remote.test.ts`; the updater's restart by `packages/core/test/update.test.ts`.

| Claim | Tag | Source |
|---|---|---|
| The task registers from Ducter's XML (UTF-16LE with BOM, SID as `UserId`, `<Count>999</Count>`) | VERIFIED | D684 live check on Windows 11 (the SID fix) |
| `conhost.exe --headless "<exe>" …` runs the worker with no window | VERIFIED | research/250 §1.4 |
| `/Run` straight after `/Create /F` can answer 0 and never run (Last Result 267011) | VERIFIED | D684 live; install now waits for `/Query` and checks the log's pid |
| **`RestartOnFailure` does not restart a program that exits non-zero.** Task Scheduler records the exit code as Last Result but counts a launched action as a successful run; the restart covers an action that fails to start | DOCUMENTED (community; Microsoft's own wording is only "if the task fails for any reason") | Microsoft Learn, *RestartOnFailure (settingsType) Element*; ServerFault 1127281 and 936459, Stack Overflow 4289360 (a task whose program exits 1 is never restarted) |
| So a worker that crashed under the task stayed down until the next sign-in, while the Run-key fallback's `--keep` parent restarted it in 10 s | INFERRED from the line above and the code (`taskXml` had no `--keep`) | `packages/cli/src/remote.ts` before this change |
| `Count` is `unsignedByte` (max 255) in the schema, yet 999 registered | DOCUMENTED + VERIFIED | Microsoft Learn, *Count (restartType) Element*; the live registration. The service accepts what its own UI offers (999); harmless |
| `Interval` must be PT1M..P31D; PT1M is in range | DOCUMENTED | Microsoft Learn, *Interval (restartType) Element* |
| **`Priority` 7 (the default, and what Ducter wrote) is `BELOW_NORMAL_PRIORITY_CLASS`, `IoPriorityLow`, `MEMORY_PRIORITY_LOW`**; 4 is `NORMAL` with normal I/O and memory | DOCUMENTED | Microsoft Learn, *Priority (settingsType) Element* |
| A child process inherits a `BELOW_NORMAL` priority class when it is not given one, so every agent and build the worker started ran below normal (and, likely, at low I/O priority) on exactly the PC the reporter bought for heavy builds; the Run key and a Mac's LaunchAgent run at normal | DOCUMENTED (class: `CreateProcess` remarks) / INFERRED (I/O and memory priority inheritance) | Microsoft Learn, *CreateProcessW*, *Scheduling Priorities* |
| `schtasks /End` ends the action's process, not necessarily its children, so `uninstall` and the updater's `/End` could leave the worker (a child of conhost) running | INFERRED (community reports; not tried) | — |
| `MultipleInstancesPolicy IgnoreNew` makes `/Run` a no-op while an instance is Running | DOCUMENTED | Microsoft Learn, *MultipleInstancesPolicy* |

**Fixed in this change (failing tests first):**
1. The task runs the worker under the same `--keep` parent as the Run key, so a crash restarts in
   10 s whatever Task Scheduler does, and the parent records `worker.pid`, so `service uninstall`
   `taskkill /T`s the whole tree and the updater can stop it.
2. `<Priority>4</Priority>`: the worker and its agents at normal CPU, I/O and memory priority.
3. The updater's `windows-task` restart: with a recorded `--keep` pid it stops that tree, `/End`s
   the instance, then `/Run`s once (the parent keeps the instance Running, so the old 30 s wait
   always timed out and `IgnoreNew` would have swallowed `/Run`). A task registered before this
   change (no pid) keeps the old path.

**Still owed live (the reporter):** sign out and in, and the worker shows awake; kill `ducter.exe`
in Task Manager and it is back within ~10 s; `service uninstall --worker` leaves no `ducter.exe`.
Tasks registered before this change pick up `--keep` and Priority 4 only when
`ducter service install --worker` is run again (the update doesn't re-register the task).

## 2. The desktop app on Windows

### 2.1 Compile (VERIFIED, 2026-11-30, Go 1.27.4)

`GOOS=windows GOARCH=amd64 CGO_ENABLED=0 go build ./...` in `apps/desktop` failed in exactly three
packages, all on Unix syscalls: `internal/imessage/host.go` (`syscall.Stat_t`),
`internal/update/asks.go` and `update.go` (`syscall.Kill`, `Setpgid`, `syscall.Access`,
`syscall.Stat`), and, once those passed, `internal/local/jobs.go` (`Setpgid`, `Kill(-pid)`). With
those syscalls moved behind `//go:build !windows` / `windows` files (this change), the whole app
compiles, `go vet` is clean for windows/amd64, and `go build .` links a 63.7 MB PE32+ x86-64
`ducter-desktop.exe`. It is built as a console program (no `-H=windowsgui`); whether it draws a
window was not tried (no Windows desktop here). CI now vets and builds windows/amd64 so it stays
compiling.

### 2.2 What MyGo gives on Windows (DOCUMENTED, `github.com/egoist/mygo@v0.10.0`, read only)

- A real Windows backend: `internal/windows` (105 files, ~28k lines) behind
  `windows && (amd64 || arm64)`; pages in WebView2, native `ui` drawn on the GPU.
- Tray (`Shell_NotifyIcon`), notifications, Credential Manager secrets (`secrets.go`), start at
  login through the per-user Run key with Task Manager's StartupApproved respected (`login.go`),
  jump lists, deep links, dark menus, title bar.
- Shipping: an NSIS installer (`cmd/mygo/nsis.go`), Authenticode signing with signtool or Azure
  Trusted Signing (`winsign.go`), signed auto-updates with a per-platform manifest
  (`docs/updates.md`), and `-H=windowsgui` set by `mygo build` (`cmd/mygo/build.go:273`).

Ducter's app is MyGo's **native `ui`** (`internal/views`, ~166k lines), not a web page, so the screens
themselves carry over; what differs is fonts (Segoe UI and a CJK fallback instead of the Mac stack;
the view tests measure text with the Mac's fonts), window chrome and the UI bar's checklist on a
Windows screen.

### 2.3 What is macOS-only at run time (INFERRED from the code)

| Piece | Lines | On Windows |
|---|---|---|
| `internal/imessage` (chat.db, AppleScript, D277) | 2,689 | off |
| `internal/macax` (status item) | 65 | `statusitem_other.go` exists; MyGo's tray instead |
| `internal/voice/system_darwin.go` (Speech, D305) | part of 1,672 | off at first |
| `internal/local` (the home and worker as LaunchAgents, BTM, `/bin/bash` jobs) | 2,983 | not needed for a client of a home elsewhere; a local home is the CLI's task (research/250) |
| `internal/update` (bundle swap by `/bin/sh`, launchctl, notarization) | 2,603 | replaced by MyGo's Windows updater + Authenticode; `writable` is false on Windows so it never half-swaps |
| `internal/appdock`, `media/pdf_darwin.go`, `flush_darwin.go`, entitlements | small | stubs exist |
| Keychain | — | MyGo's Credential Manager secrets |

### 2.4 The options

| Option | Cost | What the person gets | Verdict |
|---|---|---|---|
| **A. The web client as an installed app** (Edge/Chrome "Install", the app already ships `manifest.webmanifest` and `sw.js`) | ~0: a docs page | The whole web client in its own window, taskbar icon, push notifications. Needs a secure context: `https://` or `localhost` (DOCUMENTED, W3C Secure Contexts / service-worker rules), so a home on plain `http://<lan-ip>` can't install or push | **Now**, as the answer for today |
| **B. A thin WebView2 shell** around the web client | 1–2 weeks + signing + updater | Little over A: the same pages, plus a tray. A third client to keep | Rejected |
| **C. The MyGo app as a Windows client of a home elsewhere** (research/250's 2a) | ~2–3 weeks INFERRED; the compile step is done | The Mac app's own screens, tray, notifications, signed installer and updates, from one codebase | **Recommended** next step when the reporter (or a second Windows user) is ready to test |
| D. C plus a local home on Windows (250's 2b) | +3–4 weeks INFERRED | One Windows PC that is the whole Ducter | Later, demand-driven |

## 3. Implications for Ducter

1. A Windows worker's crash recovery and priority were wrong in a way only a real desktop would
   have shown, and slowly; both are fixed and covered by tests. The live proof is still owed and is
   now three concrete checks for the reporter (§1).
2. Point Windows people at the installed web app today: it is real, costs nothing to build, and
   is honest about its one limit (HTTPS or localhost).
3. The native Windows client is the MyGo app itself, not a new app: it compiles for windows/amd64
   now and CI keeps it that way. Next: `-H=windowsgui`, MyGo tray in place of the status item, the
   Windows font stack in `internal/theme`, NSIS + signing in `release.yml`, then the UI bar on a
   Windows screen. Proposed as D-PENDING in `design/decisions.md` (not decided).

## Summary

The task path's two defects (no restart after a crash; below-normal CPU and low I/O priority for
every agent) are fixed by running it under the `--keep` parent at Priority 4; the updater stops that
tree before running the task again. The desktop app compiles and links for windows/amd64 after
its Unix syscalls moved behind build tags; MyGo covers WebView2, tray, notifications, secrets,
login items, an NSIS installer, Authenticode and updates on Windows. Recommendation: the installed
web app now, the MyGo app as a Windows client of a home elsewhere next, no WebView2 shell.
