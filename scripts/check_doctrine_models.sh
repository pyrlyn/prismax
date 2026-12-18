#!/usr/bin/env bash
# Exercise the generated PHP through the official Doctrine ORM and a fresh memory database.
set -euo pipefail
root=$(cd -- "$(dirname -- "$0")/.." && pwd)
fixture="$root/test/fixtures/doctrine"
php_bin=${PHP_BIN:-php}
composer_bin=${COMPOSER_BIN:-composer}

"$php_bin" -r 'if (!extension_loaded("pdo_sqlite")) { fwrite(STDERR, "PDO SQLite is required.\n"); exit(1); }'
test -f "$fixture/composer.lock"
"$composer_bin" --working-dir="$fixture" validate --no-check-publish --no-check-all
"$composer_bin" --working-dir="$fixture" install --no-plugins --no-scripts --no-interaction --prefer-dist
cd -- "$root"
pnpm build
output=$(mktemp -d)
trap 'rm -rf -- "$output"' EXIT
node dist/cli.js generate --adapter doctrine --schema "$fixture/schema.prisma" --out "$output"
"$php_bin" -l "$output/Account.php"
"$php_bin" -l "$output/Marker.php"
"$php_bin" "$fixture/prove.php" "$output"
