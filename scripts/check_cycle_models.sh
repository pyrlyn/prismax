#!/usr/bin/env bash
# Exercise the generated PHP through the official Cycle ORM and a fresh memory database.
set -euo pipefail
root=$(cd -- "$(dirname -- "$0")/.." && pwd)
fixture="$root/test/fixtures/cycle"
php_bin=${PHP_BIN:-php}
composer_bin=${COMPOSER_BIN:-composer}

"$php_bin" -r 'if (!extension_loaded("pdo_sqlite")) { fwrite(STDERR, "PDO SQLite is required.\n"); exit(1); }'
test -f "$fixture/composer.lock"
"$composer_bin" --working-dir="$fixture" validate --no-check-publish --no-check-all
"$composer_bin" --working-dir="$fixture" install --no-plugins --no-scripts --no-interaction --prefer-dist
cd -- "$root"
test -f dist/cli.js
output=$(mktemp -d)
trap 'rm -rf -- "$output"' EXIT
node dist/cli.js generate --adapter cycle --config "$fixture/prisma.config.ts" --out "$output"
status=0
PRISMAX_CYCLE_CONTRACT=./composite.prisma node dist/cli.js generate --adapter cycle \
  --config "$fixture/prisma.config.ts" --out "$output/rejected" >"$output/rejection.log" 2>&1 || status=$?
test "$status" -eq 1
grep -qF 'CYCLE_ID' "$output/rejection.log"
test ! -e "$output/rejected"

"$php_bin" -l "$output/Entity/Account.php"
"$php_bin" -l "$output/Entity/Marker.php"
"$php_bin" -l "$output/schema.php"
"$php_bin" "$fixture/prove.php" "$output"
