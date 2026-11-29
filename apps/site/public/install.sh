#!/bin/sh
# Install Ducter: https://ducter.ai
#
#   curl -fsSL https://ducter.ai/install.sh | sh
#   curl -fsSL https://ducter.ai/install.sh | sh -s -- --service   # Linux: also run it as a service
#   curl -fsSL https://ducter.ai/install.sh | sh -s -- --no-cli     # Mac: the app only, no `ducter` link
#   curl -fsSL https://ducter.ai/install.sh | sh -s -- worker <address> --code <code>
#       # lend this computer to your Ducter at <address> (D347): install, join with the code, and
#       # keep it doing tasks as a service. Safe to run again: an install already at this version
#       # and a join that still works are kept. The line comes from 借一台电脑来干活 / Lend a computer.
#
# Linux, run as root (a fresh server you logged into as root): Ducter is installed for an ordinary
# user and runs as it (D549): the user you came from with sudo, else DUCTER_USER, else a user
# `ducter`, made when it isn't there, with linger on. Claude Code won't run as root, and a task
# running as root can change the whole computer. `sh -s -- --as-root` keeps everything as root.
#
# Mac (Apple silicon or Intel): downloads the signed app for this Mac's CPU from the latest GitHub
# release, checks its SHA-256 and its notarization, and puts Ducter.app in /Applications. Then it
# links ~/.local/bin/ducter to the app's own `ducter` command (Contents/Helpers/ducter), as the
# app's own "Use ducter in Terminal" does: only where there's no `ducter` yet or it's a link into a
# Ducter.app; any other file or link is left alone. If ~/.local/bin isn't on PATH, it adds one
# marked block to your shell profile ("# added by Ducter", once; `ducter uninstall --all` removes it).
# A shell under Rosetta says x86_64 on an Apple silicon Mac; hw.optional.arm64 tells them apart.
# Linux (x64, arm64): downloads the `ducter` bundle, checks its SHA-256, and runs the bundle's own
# install.sh (it puts `ducter` in ~/.local/bin); arguments after `sh -s --` go to that script,
# except the Mac's --no-cli, which is dropped.
#
#   DUCTER_VERSION=0.0.1   install that version instead of the latest release
#
# Internal, for testing this script (design/release/README.md):
#   DUCTER_DOWNLOAD_BASE   where the release files are (e.g. file:///tmp/mirror); needs DUCTER_VERSION
#   DUCTER_APP_DIR         install Ducter.app here instead of /Applications
#   DUCTER_BIN_DIR         put the `ducter` link here instead of ~/.local/bin
#   DUCTER_NO_OPEN=1       don't open the app afterwards
#
# The asset names below must match .github/workflows/release.yml (scripts/install-sh.test.ts checks it).
set -eu

REPO="wey-gu/ducter"

say() { printf '%s\n' "$*"; }
fail() { printf 'Ducter install: %s\n' "$*" >&2; exit 1; }
need() { command -v "$1" >/dev/null 2>&1 || fail "$1 is needed. $2"; }

fetch() { # url file
  curl -fsSL --retry 2 -o "$2" "$1" ||
    fail "couldn't download $1. Is Ducter $VERSION released? See https://github.com/$REPO/releases"
}

sha256() {
  if command -v shasum >/dev/null 2>&1; then shasum -a 256 "$1" | cut -d' ' -f1
  else sha256sum "$1" | cut -d' ' -f1; fi
}

verify() { # dir asset
  want="$(grep "  $2\$" "$1/SHA256SUMS.txt" | cut -d' ' -f1)"
  [ -n "$want" ] || fail "SHA256SUMS.txt doesn't list $2."
  [ "$(sha256 "$1/$2")" = "$want" ] || fail "$2 doesn't match its checksum. Nothing was installed; try again."
  say "  Checksum OK"
}

latest() {
  v="$(curl -fsSL "https://api.github.com/repos/$REPO/releases/latest" 2>/dev/null |
    sed -n 's/^ *"tag_name": *"v\{0,1\}\([^"]*\)".*/\1/p' | head -1)" || true
  if [ -z "$v" ]; then # no API (rate limit): the release page redirects to .../tag/vX
    v="$(curl -fsSLI -o /dev/null -w '%{url_effective}' "https://github.com/$REPO/releases/latest" 2>/dev/null |
      sed -n 's#.*/releases/tag/v\{0,1\}\([^/]*\)$#\1#p')" || true
  fi
  [ -n "$v" ] || fail "couldn't find the latest release at https://github.com/$REPO/releases"
  printf '%s' "$v"
}

# mac_arch: arm64 on Apple silicon (a Rosetta shell says x86_64), x64 on an Intel Mac.
mac_arch() {
  m="$(uname -m)"
  if [ "$m" = arm64 ] || [ "$m" = aarch64 ]; then printf '%s' arm64; return 0; fi
  if [ "$(sysctl -n hw.optional.arm64 2>/dev/null || echo 0)" = 1 ]; then printf '%s' arm64; return 0; fi
  if [ "$m" = x86_64 ] || [ "$m" = amd64 ]; then printf '%s' x64; return 0; fi
  fail "Ducter runs on a Mac with Apple silicon or an Intel chip (macOS 13 or later); this Mac says $m."
}

install_mac() {
  arch="$(mac_arch)"
  dmg="Ducter-$VERSION-$arch.dmg"
  dir="${DUCTER_APP_DIR:-/Applications}"
  dest="$dir/Ducter.app"

  say "Downloading Ducter $VERSION for Mac…"
  fetch "$BASE/$dmg" "$TMP/$dmg"
  fetch "$BASE/SHA256SUMS.txt" "$TMP/SHA256SUMS.txt"
  verify "$TMP" "$dmg"

  MNT="$TMP/mnt"
  mkdir -p "$MNT"
  hdiutil attach -nobrowse -readonly -noautoopen -quiet -mountpoint "$MNT" "$TMP/$dmg" ||
    fail "couldn't open $dmg."
  [ -d "$MNT/Ducter.app" ] || fail "$dmg has no Ducter.app."
  if ! spctl -a -vv "$MNT/Ducter.app" 2>"$TMP/spctl" || ! grep -q 'Notarized Developer ID' "$TMP/spctl"; then
    fail "this copy of Ducter isn't signed and notarized by its developer, so it wasn't installed."
  fi
  say "  Signed and notarized"

  sudo=""
  if [ ! -w "$dir" ] || { [ -e "$dest" ] && [ ! -w "$dest" ]; }; then
    say "$dir isn't writable by you, so copying the app there needs your password (sudo, for the copy only)."
    sudo="sudo"
  fi

  # Quit the copy being replaced (only if it runs from $dest), so it isn't swapped out under itself.
  if [ -e "$dest" ] && pgrep -f "$dest/Contents/MacOS/" >/dev/null 2>&1; then
    say "Quitting Ducter to update it…"
    osascript -e 'quit app "Ducter"' >/dev/null 2>&1 || true
    i=0
    while pgrep -f "$dest/Contents/MacOS/" >/dev/null 2>&1 && [ $i -lt 20 ]; do sleep 0.5; i=$((i + 1)); done
  fi

  say "Installing to ${dest}…"
  $sudo rm -rf "$dir/.Ducter.app.new"
  $sudo ditto "$MNT/Ducter.app" "$dir/.Ducter.app.new"
  $sudo rm -rf "$dest"
  $sudo mv "$dir/.Ducter.app.new" "$dest"
  hdiutil detach -quiet "$MNT" 2>/dev/null && MNT=""

  # Ducter kept running in the background from this app: restart it on the new version.
  plist="$HOME/Library/LaunchAgents/co.nowledge.ducter.agent.plist"
  if [ -f "$plist" ] && grep -q "$dest/" "$plist"; then
    launchctl kickstart -k "gui/$(id -u)/co.nowledge.ducter.agent" >/dev/null 2>&1 || true
  fi

  [ "$NO_CLI" = 1 ] || link_cli "$dest/Contents/Helpers/ducter"

  say ""
  say "Ducter $VERSION is installed."
  if [ "${DUCTER_NO_OPEN:-}" = 1 ]; then
    say "Open it from $dir."
  else
    open "$dest" && say "Opening it now. It checks this Mac, then opens the conversation."
  fi
}

# link_cli cli: make $BIN/ducter a link to the app's CLI. A link into a Ducter.app (an older or
# moved copy) is replaced; a regular file (a from-source install) or another tool's link is kept.
# Mirrors LinkCLI in apps/desktop/internal/local/shell.go.
link_cli() {
  cli="$1"
  bin="${DUCTER_BIN_DIR:-$HOME/.local/bin}"
  link="$bin/ducter"
  [ -x "$cli" ] || { say "  This app has no ducter command; skipped the link."; return 0; }
  case "$cli" in /Volumes/* | */AppTranslocation/*) # a link there would break once it's unmounted
    say "  Ducter isn't in a folder it stays in, so the ducter link was skipped."; return 0 ;;
  esac
  if [ -L "$link" ]; then
    to="$(readlink "$link" 2>/dev/null || true)"
    if [ "$to" = "$cli" ]; then
      say "  ducter → $(tilde "$link") (already linked)"
      on_path "$bin"
      return 0
    fi
    case "$to" in
      */Ducter.app/Contents/Helpers/ducter) rm -f "$link" ;;
      *) say "  $(tilde "$link") already links to $to, so it was left alone."
         say "  The app's own: $cli"
         return 0 ;;
    esac
  elif [ -e "$link" ]; then
    say "  $(tilde "$link") is already there (not from the app), so it was left alone."
    say "  The app's own: $cli"
    return 0
  fi
  if ! { mkdir -p "$bin" && ln -s "$cli" "$link"; }; then
    say "  Couldn't link $(tilde "$link"); skipped."
    return 0
  fi
  say "  ducter → $(tilde "$link")"
  on_path "$bin"
}

tilde() { case "$1" in "$HOME"/*) printf '~%s' "${1#"$HOME"}" ;; *) printf '%s' "$1" ;; esac; }

on_path() { # dir
  case ":$PATH:" in *":$1:"* | *":$1/:"*) return 0 ;; esac
  if add_path_rc "$1"; then
    say "  $(tilde "$1") is on PATH in new terminals ($(tilde "$RC")). To use ducter in this one now:"
    say "    export PATH=\"$1:\$PATH\""
  else
    say "  $(tilde "$1") isn't on your PATH. To use ducter in Terminal: export PATH=\"$1:\$PATH\""
  fi
}

# add_path_rc DIR: puts DIR on PATH in your shell's profile, once: a marked block that
# `ducter uninstall --all` removes. Sets RC to the profile. (Same in scripts/install.sh.)
add_path_rc() {
  shown="$1"
  case "$1" in "$HOME"/*) shown="\$HOME${1#"$HOME"}" ;; esac
  line="export PATH=\"$shown:\$PATH\""
  case "${SHELL:-}" in
    */zsh) RC="$HOME/.zshrc" ;;
    */bash) if [ "$(uname)" = Darwin ]; then RC="$HOME/.bash_profile"; else RC="$HOME/.bashrc"; fi ;;
    */fish) RC="$HOME/.config/fish/config.fish"; line="set -gx PATH \"$shown\" \$PATH" ;;
    *) RC="$HOME/.profile" ;;
  esac
  if [ -f "$RC" ] && grep -q '^# added by Ducter' "$RC"; then return 0; fi
  mkdir -p "$(dirname "$RC")" &&
    printf '\n# added by Ducter (ducter uninstall --all removes these lines)\n%s\n# end of Ducter'\''s lines\n' "$line" >>"$RC"
}

install_linux() {
  case "$(uname -m)" in
    x86_64 | amd64) arch=x64 ;;
    aarch64 | arm64) arch=arm64 ;;
    *) fail "Ducter runs on x64 and arm64 Linux; this machine is $(uname -m)." ;;
  esac
  name="ducter-$VERSION-linux-$arch"

  say "Downloading Ducter $VERSION for Linux ($arch)…"
  fetch "$BASE/$name.tar.gz" "$TMP/$name.tar.gz"
  fetch "$BASE/SHA256SUMS.txt" "$TMP/SHA256SUMS.txt"
  verify "$TMP" "$name.tar.gz"
  need tar "Install tar with your package manager."
  tar -xzf "$TMP/$name.tar.gz" -C "$TMP" || fail "couldn't unpack $name.tar.gz."
  [ -f "$TMP/$name/install.sh" ] || fail "$name.tar.gz has no install.sh."

  # --no-cli is the Mac's (the app without a link); Linux always installs the command, and the
  # bundle's install.sh refuses flags it doesn't know.
  for a; do shift; [ "$a" = --no-cli ] || set -- "$@" "$a"; done

  # With --service, the bundle's install.sh ends by running the service, whose last lines say
  # what's next (ducter tailscale first on a server in a tailnet, else ducter anywhere, a domain,
  # Tailscale, an SSH tunnel); without it, it says how to start.
  # D347: in worker mode the bundle leaves out a home's next steps (this script joins next).
  DUCTER_INSTALL_FOR="${INSTALL_FOR:-}" sh "$TMP/$name/install.sh" "$@" </dev/null
}

# worker_args worker <address> --code <code> [--name <name>]: sets W_URL, W_CODE, W_NAME.
worker_args() {
  shift
  W_URL="" W_CODE="" W_NAME="" W_ROOT="${DUCTER_AS_ROOT:-0}"
  while [ $# -gt 0 ]; do
    case "$1" in
      --code) [ $# -ge 2 ] || fail "--code needs the code."; W_CODE="$2"; shift 2 ;;
      --code=*) W_CODE="${1#*=}"; shift ;;
      --name) [ $# -ge 2 ] || fail "--name needs a name."; W_NAME="$2"; shift 2 ;;
      --name=*) W_NAME="${1#*=}"; shift ;;
      --as-root) W_ROOT=1; shift ;;
      -*) fail "worker doesn't take $1. Use: worker <address> --code <code>" ;;
      *) [ -z "$W_URL" ] || fail "worker takes one address; got $W_URL and $1."; W_URL="$1"; shift ;;
    esac
  done
  [ -n "$W_URL" ] && [ -n "$W_CODE" ] || fail "use: sh -s -- worker <address> --code <code> (the line from Lend a computer)."
  case "$W_URL" in http://* | https://*) ;; *) W_URL="https://$W_URL" ;; esac
  W_URL="${W_URL%/}"
}

# reach_home URL: this computer only dials out to the home; if it can't, nothing else will work.
reach_home() {
  curl -fsS -m 10 -o /dev/null "$1/health" 2>/dev/null ||
    fail "this computer can't reach $1. It only needs to reach that address (outbound; nothing comes in). Check: curl -sS -m 10 $1/health"
  say "  Reaches $1"
}

# installed CLI: the version it says, or nothing.
installed() { [ -x "$1" ] && "$1" version 2>/dev/null | sed -n 's/^ducter \([^ ]*\).*/\1/p' | head -1; }

# worker_main: install (unless this version is here), then join and keep the worker running.
worker_main() {
  reach_home "$W_URL"
  # D549: as root on Linux, the worker is installed for an ordinary user and runs as it (the bundle's
  # install.sh makes that user: the sudo user, else DUCTER_USER, else `ducter`), so Claude Code
  # can take its tasks. --as-root keeps everything as root.
  AS=""
  if [ "$os" = Linux ] && [ "$(id -u)" = 0 ] && [ "$W_ROOT" != 1 ]; then
    if [ -n "${DUCTER_USER:-}" ]; then AS="$DUCTER_USER"
    elif [ -n "${SUDO_USER:-}" ] && [ "$SUDO_USER" != root ]; then AS="$SUDO_USER"
    else AS=ducter; fi
  fi
  as_home() { getent passwd "$AS" 2>/dev/null | cut -d: -f6; }
  if [ "$os" = Darwin ]; then
    cli="${DUCTER_APP_DIR:-/Applications}/Ducter.app/Contents/Helpers/ducter"
  elif [ -n "$AS" ]; then
    cli="$(as_home)/.local/bin/ducter"
  else
    cli="${DUCTER_PREFIX:-$HOME/.local}/bin/ducter"
  fi
  if [ "$(installed "$cli")" = "$VERSION" ]; then
    say "Ducter $VERSION is already installed."
  elif [ "$os" = Darwin ]; then
    DUCTER_NO_OPEN=1 install_mac
  elif [ "$W_ROOT" = 1 ]; then
    INSTALL_FOR=worker install_linux --as-root
  else
    INSTALL_FOR=worker install_linux
  fi
  [ -z "$AS" ] || cli="$(as_home)/.local/bin/ducter"
  [ -x "$cli" ] || fail "ducter isn't at $cli after installing."
  say ""
  say "Joining $W_URL…"
  set -- "$cli" worker "$W_URL" --code "$W_CODE"
  [ -z "$W_NAME" ] || set -- "$@" --name "$W_NAME"
  set -- "$@" --service
  if [ -n "$AS" ]; then
    uid="$(id -u "$AS")"
    say "  (as $AS)"
    runuser -u "$AS" -- env -i HOME="$(as_home)" USER="$AS" LOGNAME="$AS" PATH=/usr/local/bin:/usr/bin:/bin \
      XDG_RUNTIME_DIR="/run/user/$uid" DBUS_SESSION_BUS_ADDRESS="unix:path=/run/user/$uid/bus" ${LANG:+LANG="$LANG"} "$@" </dev/null
  else
    "$@" </dev/null
  fi
}

main() {
  need curl "Install curl with your package manager (e.g. sudo apt install curl), then run this again."
  command -v shasum >/dev/null 2>&1 || command -v sha256sum >/dev/null 2>&1 ||
    fail "shasum or sha256sum is needed to check the download. Install coreutils (or perl's shasum)."

  os="$(uname -s)"
  WORKER=0
  if [ "${1:-}" = worker ]; then worker_args "$@"; WORKER=1; fi
  case "$os" in
    Darwin) mac_arch >/dev/null ;;
    Linux) ;;
    *) fail "Ducter installs on macOS and Linux; this is $os." ;;
  esac

  VERSION="${DUCTER_VERSION:-}"
  VERSION="${VERSION#v}"
  if [ -n "${DUCTER_DOWNLOAD_BASE:-}" ]; then
    [ -n "$VERSION" ] || fail "DUCTER_DOWNLOAD_BASE needs DUCTER_VERSION."
    BASE="${DUCTER_DOWNLOAD_BASE%/}"
  else
    [ -n "$VERSION" ] || VERSION="$(latest)"
    BASE="https://github.com/$REPO/releases/download/v$VERSION"
  fi

  TMP="$(mktemp -d "${TMPDIR:-/tmp}/ducter-install.XXXXXX")"
  MNT=""
  trap 'cleanup' EXIT
  trap 'exit 130' INT TERM

  NO_CLI=0
  if [ "$WORKER" = 1 ]; then
    worker_main
    return
  fi
  if [ "$os" = Darwin ]; then
    for a in "$@"; do
      case "$a" in
        --no-cli) NO_CLI=1 ;;
        *) say "Ignoring $a: on a Mac the only option is --no-cli." ;;
      esac
    done
    install_mac
  else
    install_linux "$@"
  fi
}

cleanup() {
  if [ -n "${MNT:-}" ]; then hdiutil detach -quiet -force "$MNT" 2>/dev/null || true; fi
  if [ -n "${TMP:-}" ]; then rm -rf "$TMP"; fi
}

# Everything runs from here, so `curl | sh` has read the whole script before it starts.
main "$@"
