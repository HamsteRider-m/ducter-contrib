#!/bin/sh
# D-PENDING: the iPhone app's rules for a talk through the lock (apps/ios/Ducter/TalkHold.swift),
# compiled with a tiny checker. macOS only; needs no device, simulator or network.
set -eu
ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
OUT="${TMPDIR:-/tmp}/ducter-talk-hold.$$"
trap 'rm -f "$OUT"' EXIT
swiftc -O -o "$OUT" "$ROOT/apps/ios/Ducter/TalkHold.swift" "$ROOT/apps/ios/scripts/talk-hold/main.swift"
"$OUT"
