#!/usr/bin/env bash
set -euo pipefail
root=$(cd -- "$(dirname -- "$0")/.." && pwd)
fixture="$root/test/fixtures/sqlite-net"
work=$(mktemp -d); trap 'rm -rf -- "$work"' EXIT
cp "$fixture"/{Proof.csproj,Program.cs,packages.lock.json} "$work"
node "$root/dist/cli.js" generate --config "$fixture/prisma.config.ts" --generator sqlite-net --out "$work"
status=0
node "$root/dist/cli.js" generate --config "$fixture/unsupported.config.ts" --generator sqlite-net --out "$work/rejected" 2>"$work/err" || status=$?
test "$status" = 1; grep -F 'unsupported Prisma 8 default' "$work/err"; test ! -e "$work/rejected"
dotnet restore "$work/Proof.csproj" --locked-mode
dotnet run --project "$work/Proof.csproj" --no-restore
