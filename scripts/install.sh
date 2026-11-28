#!/bin/sh
# Installs Ducter on this Mac or Linux server: the `ducter` binary, plus the desktop app when Go
# is present (Mac only).
#
#   scripts/install.sh                      # build from this checkout, install to ~/.local/bin
#   scripts/install.sh --prefix /opt/ducter # install to /opt/ducter/bin
#   scripts/install.sh --from DIR           # install prebuilt binaries from DIR (no build tools needed)
#   scripts/install.sh --bundle DIR         # build a folder you can hand to a friend:
#                                           #   DIR/ducter, DIR/ducter-desktop, DIR/install.sh, DIR/README.txt
#   scripts/install.sh --linux DIR          # build Linux bundles DIR/linux-arm64 and DIR/linux-x64
#                                           #   (copy one to the server, run its install.sh there)
#   scripts/install.sh --windows DIR        # cross-build DIR/windows-x64/ducter.exe (x64 only)
#   scripts/install.sh --service            # Linux: also run Ducter as a systemd user service
#   scripts/install.sh --as-root            # Linux, run as root: install for root itself (not advised)
#
# Run as root on Linux (a fresh server you logged into as root), it installs Ducter for an
# ordinary user and runs it as that user (D549): the one you came from with sudo ($SUDO_USER),
# else DUCTER_USER, else a user named `ducter`, made here when it isn't there. Claude Code
# refuses to run as root, and a task that runs as root can change the whole computer. It turns on
# linger for that user, so its service starts at boot, and runs the rest of this script as it.
# --as-root (or DUCTER_AS_ROOT=1) keeps the old way: everything as root.
#
# What it touches: $PREFIX/bin/ducter and $PREFIX/bin/ducter-desktop (on Linux, Poppler from the
# system's packages when that needs no password: DUCTER_NO_POPPLER=1 skips it; with --service,
# ~/.config/systemd/user/ducter.service). So `ducter` works right away: as root (or with a
# writable /usr/local/bin) it links /usr/local/bin/ducter to it; otherwise, if $PREFIX/bin isn't
# on PATH, it adds one marked block to your shell profile ("# added by Ducter"; added once,
# and `ducter uninstall --all` takes it out). Messages follow your locale (LANG); DUCTER_LOCALE=zh or en chooses.
set -eu

PREFIX="${DUCTER_PREFIX:-$HOME/.local}"
PREFIX_SAID=""
FROM=""
BUNDLE=""
LINUX=""
WINDOWS=""
WINDOWS_TITLE="Ducter"
WINDOWS_PUBLISHER="Nowledge"
WINDOWS_VERSION=""
SERVICE=0
AS_ROOT="${DUCTER_AS_ROOT:-0}"
while [ $# -gt 0 ]; do
  case "$1" in
    --prefix) PREFIX="$2"; PREFIX_SAID="$2"; shift 2 ;;
    --prefix=*) PREFIX="${1#*=}"; PREFIX_SAID="$PREFIX"; shift ;;
    --as-root) AS_ROOT=1; shift ;;
    --from) FROM="$2"; shift 2 ;;
    --from=*) FROM="${1#*=}"; shift ;;
    --bundle) BUNDLE="$2"; shift 2 ;;
    --bundle=*) BUNDLE="${1#*=}"; shift ;;
    --linux) LINUX="$2"; shift 2 ;;
    --linux=*) LINUX="${1#*=}"; shift ;;
    --windows) WINDOWS="$2"; shift 2 ;;
    --windows=*) WINDOWS="${1#*=}"; shift ;;
    --windows-title) WINDOWS_TITLE="$2"; shift 2 ;;
    --windows-title=*) WINDOWS_TITLE="${1#*=}"; shift ;;
    --windows-publisher) WINDOWS_PUBLISHER="$2"; shift 2 ;;
    --windows-publisher=*) WINDOWS_PUBLISHER="${1#*=}"; shift ;;
    --windows-version) WINDOWS_VERSION="$2"; shift 2 ;;
    --windows-version=*) WINDOWS_VERSION="${1#*=}"; shift ;;
    --service) SERVICE=1; shift ;;
    -h|--help) sed -n '2,31p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) echo "unknown option: $1 (try --help)" >&2; exit 2 ;;
  esac
done

# Same order as the ducter CLI: DUCTER_LOCALE, then LC_ALL > LC_MESSAGES > LANG.
LOC=en
for v in "${DUCTER_LOCALE:-}" "${LC_ALL:-}" "${LC_MESSAGES:-}" "${LANG:-}"; do
  case "$v" in
    "") continue ;;
    zh*|ZH*) LOC=zh; break ;;
    C|POSIX) continue ;;
    *) LOC=en; break ;;
  esac
done
# m "中文" "English": prints the one that matches the locale.
m() { if [ "$LOC" = zh ]; then printf '%s\n' "$1"; else printf '%s\n' "$2"; fi; }
step() { printf '\n'; m "$1" "$2"; }
ok() { printf '  \033[32m✓\033[0m '; m "$1" "$2"; }
[ -t 1 ] || ok() { printf '  ✓ '; m "$1" "$2"; }
tilde() { case "$1" in "$HOME"/*) printf '~%s' "${1#"$HOME"}" ;; *) printf '%s' "$1" ;; esac; }

# add_path_rc DIR: puts DIR on PATH in your shell's profile, once: a marked block that
# `ducter uninstall --all` removes. Sets RC to the profile. (Same in apps/site/public/install.sh.)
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

# link_global BIN: as root, or when /usr/local/bin is writable, link /usr/local/bin/ducter to
# BIN/ducter: it is on every PATH, so `ducter` works in this same shell. Only where there is no
# ducter yet or it's already a link (a ducter we put there); any other file stays.
link_global() {
  g=/usr/local/bin
  [ "$1" = "$g" ] && return 0
  if [ "$(id -u)" != 0 ] && [ ! -w "$g" ]; then return 1; fi
  [ -e "$g/ducter" ] && [ ! -L "$g/ducter" ] && return 1
  mkdir -p "$g" 2>/dev/null && ln -sfn "$1/ducter" "$g/ducter" 2>/dev/null
}

HERE="$(cd "$(dirname "$0")" && pwd)"
# When this script sits inside a bundle (next to the binaries), install from there.
if [ -z "$FROM" ] && [ -z "$BUNDLE" ] && [ -x "$HERE/ducter" ]; then FROM="$HERE"; fi

WORK="$(mktemp -d "${TMPDIR:-/tmp}/ducter-install.XXXXXX")"
trap 'rm -rf "$WORK"' EXIT

DUCTER_SRC=""
DESKTOP_SRC=""

if [ -n "$LINUX" ]; then
  ROOT="$(cd "$HERE/.." && pwd)"
  (cd "$ROOT" && bun install --frozen-lockfile >/dev/null 2>&1 || bun install >/dev/null)
  for arch in arm64 x64; do
    step "正在构建 linux-$arch 版 ducter…" "Building ducter for linux-${arch}…"
    mkdir -p "$LINUX/linux-$arch"
    DUCTER_TARGET="bun-linux-$arch" sh "$ROOT/packages/cli/build.sh" "$LINUX/linux-$arch/ducter"
    cp "$0" "$LINUX/linux-$arch/install.sh"
    chmod +x "$LINUX/linux-$arch/install.sh"
  done
  step "按服务器的 CPU 拷对应的文件夹（uname -m：aarch64 → linux-arm64，x86_64 → linux-x64）：" \
    "Copy the folder for your server's CPU (uname -m: aarch64 -> linux-arm64, x86_64 -> linux-x64):"
  printf '  scp -r %s/linux-x64 you@server:ducter && ssh you@server '\''sh ducter/install.sh --service'\''\n' "$LINUX"
  exit 0
fi

if [ -n "$WINDOWS" ]; then
  ROOT="$(cd "$HERE/.." && pwd)"
  [ -f "$ROOT/packages/cli/build.sh" ] || { m "请在 Ducter 仓库里运行。" "Run this from a Ducter checkout."; exit 1; }
  command -v bun >/dev/null 2>&1 || { m "构建需要 Bun。" "Bun is needed to build Ducter."; exit 1; }
  (cd "$ROOT" && bun install --frozen-lockfile >/dev/null 2>&1 || bun install >/dev/null)
  step "正在构建 windows-x64 版 ducter.exe…" "Building ducter.exe for windows-x64…"
  mkdir -p "$WINDOWS/windows-x64"
  # Bun takes the --windows-* metadata only when compiling on Windows; a cross-compile (the release's
  # ubuntu job) builds without them (0.1.107's release failed on --windows-title).
  FLAGS=""
  case "$(uname -s 2>/dev/null)" in
    MINGW*|MSYS*|CYGWIN*|Windows_NT)
      FLAGS="--windows-title $WINDOWS_TITLE --windows-publisher $WINDOWS_PUBLISHER"
      [ -n "$WINDOWS_VERSION" ] && FLAGS="$FLAGS --windows-version $WINDOWS_VERSION" ;;
  esac
  DUCTER_TARGET=bun-windows-x64 DUCTER_BUILD_FLAGS="$FLAGS" sh "$ROOT/packages/cli/build.sh" "$WINDOWS/windows-x64/ducter.exe"
  ok "ducter.exe" "ducter.exe"
  printf '  %s\n' "$WINDOWS/windows-x64/ducter.exe"
  exit 0
fi

if [ -n "$FROM" ]; then
  [ -x "$FROM/ducter" ] || { m "$FROM 里没有 ducter。" "No ducter binary in $FROM."; exit 1; }
  DUCTER_SRC="$FROM/ducter"
  [ -x "$FROM/ducter-desktop" ] && DESKTOP_SRC="$FROM/ducter-desktop"
else
  ROOT="$(cd "$HERE/.." && pwd)"
  [ -f "$ROOT/packages/cli/build.sh" ] || { m "请在 Ducter 仓库里运行，或者用 --from DIR。" "Run this from a Ducter checkout, or pass --from DIR."; exit 1; }

  step "正在构建 ducter…" "Building ducter…"
  if ! command -v bun >/dev/null 2>&1; then
    m "构建需要 Bun。安装：" "Bun is needed to build Ducter. Install it with:"
    printf '  curl -fsSL https://bun.sh/install | bash\n'
    exit 1
  fi
  (cd "$ROOT" && bun install --frozen-lockfile >/dev/null 2>&1 || bun install >/dev/null)
  sh "$ROOT/packages/cli/build.sh" "$WORK/ducter" >"$WORK/build.log" 2>&1 || { cat "$WORK/build.log"; exit 1; }
  DUCTER_SRC="$WORK/ducter"
  ok "ducter" "ducter"

  if [ "$(uname)" != "Darwin" ]; then
    m "  · 桌面端只在 Mac 上。在 Mac 上用 ducter pair 连到这台服务器。" \
      "  · The desktop app is for the Mac. Connect to this server from it with: ducter pair"
  elif command -v go >/dev/null 2>&1; then
    (cd "$ROOT/apps/desktop" && go build -o "$WORK/ducter-desktop" .)
    DESKTOP_SRC="$WORK/ducter-desktop"
    ok "桌面端" "the desktop app"
  else
    m "  · 没装 Go，先不构建桌面端。Ducter 照样能用；以后要桌面端：brew install go && scripts/install.sh" \
      "  · Go isn't installed, so no desktop app this time. Ducter still runs; to add it later: brew install go && scripts/install.sh"
  fi
fi

if [ -n "$BUNDLE" ]; then
  mkdir -p "$BUNDLE"
  cp "$DUCTER_SRC" "$BUNDLE/ducter"
  [ -n "$DESKTOP_SRC" ] && cp "$DESKTOP_SRC" "$BUNDLE/ducter-desktop"
  cp "$0" "$BUNDLE/install.sh"
  chmod +x "$BUNDLE/install.sh"
  cat >"$BUNDLE/README.txt" <<'EOF'
Ducter: a personal AI you run on your own Mac.
Ducter：在你自己的 Mac 上运行的个人 AI。

1. Open Terminal, type "sh " (with the space), drag install.sh from this folder into the
   window, and press Return.
   打开“终端”，输入 "sh "（带一个空格），把这个文件夹里的 install.sh 拖进窗口，按回车。

2. Run the line it prints at the end (usually: ducter up).
   运行它最后打印的那一行（一般是 ducter up）。

The first start checks this Mac and gives you the one command for anything missing.
You need Claude Code or Codex signed in; Ducter uses the AI plan you already have.
It installs only two files into ~/.local/bin and keeps its data in ~/.ducter.
第一次启动会检查这台 Mac，缺什么都会给出一行补上的命令。
需要先登录 Claude Code 或 Codex；Ducter 用的是你已有的 AI 订阅。
它只往 ~/.local/bin 放两个文件，数据放在 ~/.ducter。
EOF
  step "打包好了：$(tilde "$BUNDLE")" "Bundle ready: $(tilde "$BUNDLE")"
  m "把整个文件夹发给朋友。在他的 Mac 上：sh install.sh（README.txt 里写了）" \
    "Hand over the whole folder. On their Mac: sh install.sh (README.txt says so too)"
  exit 0
fi

# D506: the document check reads a PDF's pages with Poppler (pdftotext, pdftoppm); without it most of
# a PDF's layout mistakes go unseen. On Linux it comes from the system's own packages, so it is put
# in here only when that needs no password (as root, or a sudo that asks none); otherwise the one
# line to run is said, and `ducter doctor` keeps saying it. DUCTER_NO_POPPLER=1 leaves it alone.
poppler() {
  [ "$(uname)" = Linux ] || return 0
  [ "${DUCTER_NO_POPPLER:-}" = 1 ] && return 0
  if command -v pdftotext >/dev/null 2>&1 && command -v pdftoppm >/dev/null 2>&1; then return 0; fi
  if command -v apt-get >/dev/null 2>&1; then
    line="sudo apt install poppler-utils"; set -- env DEBIAN_FRONTEND=noninteractive apt-get install -y -q poppler-utils
  elif command -v dnf >/dev/null 2>&1; then
    line="sudo dnf install poppler-utils"; set -- dnf install -y -q poppler-utils
  elif command -v pacman >/dev/null 2>&1; then
    line="sudo pacman -S poppler"; set -- pacman -S --noconfirm --needed poppler
  elif command -v zypper >/dev/null 2>&1; then
    line="sudo zypper install poppler-tools"; set -- zypper --non-interactive install poppler-tools
  else
    m "  · 没有 Poppler，PDF 的版面问题多半看不出来。用你的包管理器装上 poppler。" \
      "  · No Poppler here, so most layout mistakes in a PDF go unseen. Add poppler with your package manager."
    return 0
  fi
  as=""
  if [ "$(id -u)" != 0 ]; then
    if command -v sudo >/dev/null 2>&1 && sudo -n true >/dev/null 2>&1; then as="sudo -n"; else as=no; fi
  fi
  if [ "$as" != no ]; then
    m "  · 正在装 Poppler（PDF 给你之前逐页检查用）…" "  · Adding Poppler (to check each page of a PDF before you get it)…"
    # A fresh apt image may have no package lists yet: one update, then the install again.
    if $as "$@" >"$WORK/poppler.log" 2>&1 ||
      { [ "$1" = env ] && $as env DEBIAN_FRONTEND=noninteractive apt-get update -q >>"$WORK/poppler.log" 2>&1 && $as "$@" >>"$WORK/poppler.log" 2>&1; }; then
      if command -v pdftotext >/dev/null 2>&1 && command -v pdftoppm >/dev/null 2>&1; then
        ok "Poppler（PDF 逐页检查）" "Poppler (PDF pages are checked)"
        return 0
      fi
    fi
  fi
  m "  · 没有 Poppler，PDF 的版面问题多半看不出来。装上它：" "  · No Poppler here, so most layout mistakes in a PDF go unseen. To add it:"
  printf '    %s\n' "$line"
}
# D549: a fresh server is often logged into as root (Hetzner's default). Ducter isn't installed
# for root there: Claude Code refuses to run as root, and a task that runs as root can change the
# whole computer. The ordinary user it runs as: the one who came with sudo, else DUCTER_USER, else
# `ducter` (made here when it isn't there). Root does only what needs root (that user, Poppler,
# linger so the service starts at boot); everything else runs as that user, from a copy of this
# folder it owns. --as-root (DUCTER_AS_ROOT=1) keeps it all as root.
ducter_user() {
  if [ -n "${DUCTER_USER:-}" ]; then printf '%s' "$DUCTER_USER"
  elif [ -n "${SUDO_USER:-}" ] && [ "$SUDO_USER" != root ]; then printf '%s' "$SUDO_USER"
  else printf ducter; fi
}
as_user() {
  U="$(ducter_user)"
  made=0
  if ! id -u "$U" >/dev/null 2>&1; then
    if command -v useradd >/dev/null 2>&1; then useradd --create-home --shell /bin/bash "$U" >/dev/null
    elif command -v adduser >/dev/null 2>&1; then adduser -D -s /bin/sh "$U" >/dev/null
    else m "没法新建用户 $U（没有 useradd）。先建一个普通用户，再用 DUCTER_USER=<名字> 运行；或者用 --as-root。" \
      "Couldn't make the user $U (no useradd). Make an ordinary user, then run this with DUCTER_USER=<name>; or pass --as-root."; exit 1
    fi
    made=1
  fi
  UHOME="$(getent passwd "$U" 2>/dev/null | cut -d: -f6)"
  [ -n "$UHOME" ] || UHOME="/home/$U"
  UUID="$(id -u "$U")"
  UGROUP="$(id -gn "$U")"
  step "这台电脑是用 root 登录的：Ducter 装给普通用户 $U，并以 $U 的身份运行" \
    "You're root here: Ducter is installed for the ordinary user $U, and runs as $U"
  if [ "$made" = 1 ]; then ok "新建了用户 $U（家目录 $UHOME）" "made the user $U (home $UHOME)"; else ok "用已有的用户 $U" "using the user $U"; fi
  m "  （Claude Code 不肯以 root 身份运行，而且以 root 运行的任务能改动整台电脑。要照旧装给 root：加 --as-root）" \
    "  (Claude Code won't run as root, and a task running as root can change the whole computer. To install for root anyway: --as-root)"
  poppler
  # Its service starts at boot and outlives every login: linger, and its user manager up now.
  if command -v loginctl >/dev/null 2>&1; then
    loginctl enable-linger "$U" 2>/dev/null && ok "$U 的服务开机就启动（linger）" "$U's service starts at boot (linger)"
    systemctl start "user@$UUID.service" 2>/dev/null || true
    i=0; while [ -d /run/systemd/system ] && [ ! -S "/run/user/$UUID/bus" ] && [ $i -lt 20 ]; do sleep 0.5; i=$((i + 1)); done
  fi
  D="$UHOME/.cache/ducter-install"
  rm -rf "$D" && mkdir -p "$D"
  cp "$FROM/ducter" "$D/ducter" && cp "$0" "$D/install.sh"
  [ -x "$FROM/ducter-desktop" ] && cp "$FROM/ducter-desktop" "$D/ducter-desktop"
  chown -R "$U:$UGROUP" "$UHOME/.cache" && chmod 0755 "$D/ducter" "$D/install.sh"
  set --
  [ "$SERVICE" = 1 ] && set -- --service
  [ -n "$PREFIX_SAID" ] && set -- "$@" --prefix "$PREFIX_SAID"
  ENV="HOME=$UHOME USER=$U LOGNAME=$U SHELL=/bin/bash PATH=/usr/local/bin:/usr/bin:/bin XDG_RUNTIME_DIR=/run/user/$UUID DBUS_SESSION_BUS_ADDRESS=unix:path=/run/user/$UUID/bus DUCTER_NO_POPPLER=1 DUCTER_INSTALL_USER=$U"
  for v in DUCTER_LOCALE LANG LC_ALL DUCTER_INSTALL_FOR DUCTER_PORT DUCTER_HOST; do
    eval "val=\${$v:-}"
    if [ -n "$val" ]; then ENV="$ENV $v=$val"; fi
  done
  rc=0
  if command -v runuser >/dev/null 2>&1; then
    # shellcheck disable=SC2086
    runuser -u "$U" -- env -i $ENV sh "$D/install.sh" "$@" || rc=$?
  else
    # shellcheck disable=SC2086
    su -s /bin/sh "$U" -c "env -i $ENV sh '$D/install.sh' $*" || rc=$?
  fi
  rm -rf "$D"
  if [ "$rc" = 0 ]; then
    printf '\n'
    m "Ducter 以 $U 的身份运行，数据在 $UHOME/.ducter。用 ducter 命令时先切到 $U：" \
      "Ducter runs as $U, its data in $UHOME/.ducter. To use the ducter command, switch to $U first:"
    printf '  sudo -iu %s\n' "$U"
  fi
  exit $rc
}
if [ "$(uname)" = Linux ] && [ "$(id -u)" = 0 ] && [ "$AS_ROOT" != 1 ] && [ -n "$FROM" ]; then as_user; fi

BIN="$PREFIX/bin"
mkdir -p "$BIN"
install -m 0755 "$DUCTER_SRC" "$BIN/ducter"
[ -n "$DESKTOP_SRC" ] && install -m 0755 "$DESKTOP_SRC" "$BIN/ducter-desktop"
# Copies that arrived by AirDrop or a browser carry a quarantine flag; clear it on our two files only.
if [ "$(uname)" = "Darwin" ] && command -v xattr >/dev/null 2>&1; then
  for f in "$BIN/ducter" "$BIN/ducter-desktop"; do
    [ -e "$f" ] && xattr -d com.apple.quarantine "$f" 2>/dev/null || true
  done
fi
step "Ducter 装好了" "Ducter is installed"
if [ -n "$DESKTOP_SRC" ]; then
  ok "ducter 和桌面端 → $(tilde "$BIN")" "ducter and the desktop app → $(tilde "$BIN")"
else
  ok "ducter → $(tilde "$BIN")" "ducter → $(tilde "$BIN")"
fi

case ":$PATH:" in
  *":$BIN:"*) ON_PATH=1 ;;
  *) ON_PATH=0 ;;
esac
# What to type: `ducter` when it works in this shell, else the full path.
DUCTER=ducter
if [ "$ON_PATH" = 0 ]; then
  if link_global "$BIN"; then
    ok "ducter → /usr/local/bin/ducter" "ducter → /usr/local/bin/ducter"
    case ":$PATH:" in *":/usr/local/bin:"*) ON_PATH=1 ;; esac
  fi
fi
if [ "$ON_PATH" = 0 ]; then
  DUCTER="$(tilde "$BIN")/ducter"
  if add_path_rc "$BIN"; then
    ok "$(tilde "$BIN") 已加进 PATH（$(tilde "$RC")），新开的终端里直接打 ducter" \
      "$(tilde "$BIN") is on PATH in new terminals ($(tilde "$RC"))"
    m "  在这个终端里马上能用：" "  To use it in this terminal now:"
    printf '    export PATH="%s:$PATH"\n' "$BIN"
  fi
fi

poppler

if [ "$SERVICE" = 1 ]; then
  if [ "$(uname)" = "Linux" ]; then
    step "让 Ducter 作为服务一直运行" "Running Ducter as a service"
    # Its last lines say what's next (Tailscale, a domain, or an SSH tunnel), with `ducter` as this shell types it.
    exec "$BIN/ducter" service install
  fi
  m "--service 是给 Linux 服务器用的；在 Mac 上，ducter up 就会一直运行。" \
    "--service is for Linux servers; on a Mac, ducter up keeps it running."
fi

# D347: the lend line (ducter.ai/install.sh's worker mode) joins and installs the worker service
# right after this; a home's next steps (service install, Tailscale, a domain) would only mislead.
[ "${DUCTER_INSTALL_FOR:-}" = worker ] && exit 0

step "下一步：" "Next:"
if [ "$(uname)" = "Darwin" ]; then
  printf '  %s up\n' "$DUCTER"
else
  printf '  %s service install\n' "$DUCTER"
  # D265/D318: a server already in a tailnet is told so by name; nothing assumes a public IP.
  TS_NAME=""
  if command -v tailscale >/dev/null 2>&1; then
    TS_JSON="$(tailscale status --json 2>/dev/null || true)"
    if printf '%s' "$TS_JSON" | grep -q '"BackendState": *"Running"'; then
      TS_NAME="$(printf '%s' "$TS_JSON" | grep -o '"DNSName": *"[^"]*"' | head -1 | sed 's/.*"\([^"]*\)"$/\1/; s/\.$//')"
    fi
  fi
  if [ -n "$TS_NAME" ]; then
    m "  （让它一直运行，开机自动启动。这台服务器已在你的 Tailscale 网络里（$TS_NAME）：之后运行 ducter tailscale，手机和 Mac 就能私下连上它，不开公网端口）" \
      "  (keeps it running and starts it at boot. This server is in your tailnet ($TS_NAME): then run ducter tailscale to reach it from your phone and Mac, privately, with no public ports)"
  else
    m "  （让它一直运行，开机自动启动；之后用 ducter tailscale 或 ducter domain <你的域名> 从手机和 Mac 连上它）" \
      "  (keeps it running and starts it at boot; then ducter tailscale or ducter domain <your domain> to reach it from your phone and Mac)"
  fi
fi
printf '\n'
if [ "$(uname)" = "Darwin" ]; then
  m "第一次启动会先检查这台 Mac；缺什么，会告诉你补上的那一行命令。" \
    "The first start checks this Mac, and gives you the one command for anything missing."
else
  m "第一次启动会先检查这台机器；缺什么，会告诉你补上的那一行命令。" \
    "The first start checks this machine, and gives you the one command for anything missing."
fi
