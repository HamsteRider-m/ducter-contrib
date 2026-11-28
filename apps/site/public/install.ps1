# Ducter on a Windows PC: downloads the release, checks its SHA-256, installs it for this user,
# adds it to your user PATH once, and joins the Ducter that gave you the code, as a worker that
# starts when you log in.
#
#   & ([scriptblock]::Create((irm https://ducter.ai/install.ps1))) worker <address> --code <code> [--name <name>]
#
# Safe to run twice: the same version is kept, and a join that still works is not spent again.
# No administrator: everything goes under %LOCALAPPDATA%\Programs\Ducter. Git for Windows is
# required (worktrees and the agents' shells use it); the script says how and stops without it.
#
# The line above runs this as a string: a downloaded .ps1 file needs a signature under Windows'
# default execution policy, while a scriptblock does not.
param(
  [Parameter(Position = 0)][string]$Command,
  [Parameter(Position = 1)][string]$Address,
  [Parameter(ValueFromRemainingArguments = $true)]$Rest
)

$ErrorActionPreference = "Stop"
# Windows PowerShell 5.1 defaults to old TLS; GitHub and ducter.ai need 1.2+.
try { [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12 } catch {}

function Say($text) { Write-Host $text }
function Fail($text) { Write-Host $text; exit 1 }

if ($Command -ne "worker" -or -not $Address) {
  Say "Usage: & ([scriptblock]::Create((irm https://ducter.ai/install.ps1))) worker <address> --code <code> [--name <name>]"
  exit 2
}

$Code = $null
$Name = $null
$i = 0
while ($i -lt $Rest.Count) {
  switch ($Rest[$i]) {
    "--code" { $i++; $Code = $Rest[$i] }
    "--name" { $i++; $Name = $Rest[$i] }
    default { Fail "Unknown option: $($Rest[$i])" }
  }
  $i++
}
if (-not $Code) { Fail "A code is needed: worker <address> --code <code>. Get one in Ducter under Devices." }

# Git for Windows first: without it, tasks cannot check out a worktree and Claude Code's and pi's
# terminals have no bash. Check the usual places, not only PATH (a fresh install hasn't refreshed it).
$git = Get-Command git.exe -ErrorAction SilentlyContinue
if (-not $git) {
  foreach ($p in @("$env:ProgramFiles\Git\cmd\git.exe", "${env:ProgramFiles(x86)}\Git\cmd\git.exe", "$env:LOCALAPPDATA\Programs\Git\cmd\git.exe")) {
    if (Test-Path $p) { $git = $p; break }
  }
}
if (-not $git) {
  Fail @"
Git for Windows is needed on this PC: tasks check out their work in git, and the AI agents'
terminals use its bash. Install it first, then run this line again:

  winget install --id Git.Git -e

"@
}

$Version = $env:DUCTER_VERSION
$Repo = "wey-gu/ducter"
$Headers = @{ "User-Agent" = "ducter-install" }
if (-not $Version) {
  try {
    $latest = Invoke-RestMethod -Uri "https://api.github.com/repos/$Repo/releases/latest" -Headers $Headers -UseBasicParsing
    $Version = ($latest.tag_name -replace "^v", "")
  } catch {
    Fail "Couldn't ask GitHub for the latest Ducter release: $($_.Exception.Message)"
  }
}
if (-not $Version) { Fail "Couldn't tell which Ducter version to install." }

$Dest = Join-Path $env:LOCALAPPDATA "Programs\Ducter"
$Exe = Join-Path $Dest "ducter.exe"
$Base = "https://github.com/$Repo/releases/download/v$Version"
$Asset = "ducter-$Version-windows-x64.zip"
$Tmp = Join-Path ([IO.Path]::GetTempPath()) ("ducter-install-" + [Guid]::NewGuid().ToString("N"))
New-Item -ItemType Directory -Force -Path $Tmp | Out-Null

function SameVersion {
  if (-not (Test-Path $Exe)) { return $false }
  try { return ((& $Exe version 2>$null) -match "\b$([Regex]::Escape($Version))\b") } catch { return $false }
}

if (-not (SameVersion)) {
  Say "Downloading Ducter $Version for Windows (x64)…"
  $zip = Join-Path $Tmp $Asset
  $sums = Join-Path $Tmp "SHA256SUMS.txt"
  try {
    Invoke-WebRequest -Uri "$Base/$Asset" -OutFile $zip -UseBasicParsing
    Invoke-WebRequest -Uri "$Base/SHA256SUMS.txt" -OutFile $sums -UseBasicParsing
  } catch {
    Remove-Item -Recurse -Force $Tmp -ErrorAction SilentlyContinue
    Fail "Couldn't download Ducter ${Version}: $($_.Exception.Message)"
  }
  # The checksum is the installer's own check: a truncated or replaced zip never runs.
  $want = $null
  foreach ($line in Get-Content $sums) {
    if ($line -match "^\s*([0-9a-fA-F]{64})\s+\*?$([Regex]::Escape($Asset))\s*$") { $want = $Matches[1].ToLower(); break }
  }
  if (-not $want) { Remove-Item -Recurse -Force $Tmp -ErrorAction SilentlyContinue; Fail "SHA256SUMS.txt doesn't list $Asset." }
  $got = (Get-FileHash -Algorithm SHA256 -Path $zip).Hash.ToLower()
  if ($got -ne $want) { Remove-Item -Recurse -Force $Tmp -ErrorAction SilentlyContinue; Fail "The download doesn't match its SHA-256. Nothing was installed." }

  $unpacked = Join-Path $Tmp "unpacked"
  Expand-Archive -Path $zip -DestinationPath $unpacked -Force
  $new = Join-Path $unpacked "ducter.exe"
  if (-not (Test-Path $new)) { Remove-Item -Recurse -Force $Tmp -ErrorAction SilentlyContinue; Fail "The zip has no ducter.exe." }
  New-Item -ItemType Directory -Force -Path $Dest | Out-Null
  $next = Join-Path $Dest "ducter.new.exe"
  Copy-Item -Force $new $next
  try {
    Move-Item -Force $next $Exe
  } catch {
    # A running worker holds ducter.exe (Windows locks a running image): stop its task (or the
    # Run-key process) once and retry.
    & schtasks /End /TN "Ducter\Worker" 2>$null | Out-Null
    Get-Process ducter -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
    Start-Sleep -Seconds 1
    Move-Item -Force $next $Exe
  }
  Remove-Item -Recurse -Force $Tmp -ErrorAction SilentlyContinue
  Say "  ✓ Ducter $Version is in $Dest"
} else {
  Say "  ✓ Ducter $Version is already installed."
}

# The user's own Path, once: no administrator, and a new terminal finds `ducter`.
$userPath = [Environment]::GetEnvironmentVariable("Path", "User")
if (-not $userPath) { $userPath = "" }
$parts = $userPath.Split(";") | Where-Object { $_ -ne "" }
if (-not ($parts | Where-Object { $_.TrimEnd("\") -ieq $Dest.TrimEnd("\") })) {
  $newPath = (@($parts) + $Dest) -join ";"
  [Environment]::SetEnvironmentVariable("Path", $newPath, "User")
  Say "  ✓ Added $Dest to your PATH (new terminals)."
}
$env:Path = "$Dest;$env:Path"

# Join, then keep it running as a per-user task (the CLI falls back to the Run key if Windows
# refuses the task). A join that still works is kept: a second run spends no code.
$argv = @("worker", $Address, "--code", $Code, "--service")
if ($Name) { $argv += @("--name", $Name) }
& $Exe @argv
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Say ""
Say "Done. This PC now does tasks for your Ducter; tasks run in your Windows repos with your tools."
Say "Logs: $env:USERPROFILE\.ducter\worker.log"
Say "To stop it later: ducter service uninstall --worker"
