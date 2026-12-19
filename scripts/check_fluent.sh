#!/usr/bin/env bash
set -euo pipefail
root=$(cd -- "$(dirname -- "$0")/.." && pwd)
f="$root/test/fixtures/fluent"
w=$(mktemp -d); trap 'rm -rf -- "$w"' EXIT
cp "$f"/{Package.swift,Package.resolved} "$w"
mkdir -p "$w/Sources/Proof"; cp "$f/Sources/Proof/Probe.swift" "$w/Sources/Proof/"
node "$root/dist/cli.js" generate --config "$f/prisma.config.ts" --generator fluent --out "$w/Sources/Proof"
rc=0
node "$root/dist/cli.js" generate --config "$f/unsupported.config.ts" --generator fluent --out "$w/reject" 2>"$w/error" || rc=$?
test "$rc" = 1; grep -F 'unsupported Prisma 8 default' "$w/error"; test ! -e "$w/reject"
swift run --package-path "$w" --disable-automatic-resolution --jobs 2 -Xswiftc -gnone Proof
