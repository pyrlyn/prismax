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
mkdir "$output/legacy"
trap 'rm -rf -- "$output"' EXIT
node dist/cli.js generate --adapter doctrine --schema "$fixture/schema.prisma" --out "$output/legacy"
"$php_bin" -l "$output/legacy/Account.php"
"$php_bin" -l "$output/legacy/Marker.php"
"$php_bin" "$fixture/prove.php" "$output/legacy"

node dist/cli.js generate --config "$fixture/prisma8/prisma.config.ts" --generator doctrine --out "$output/prisma8"
"$php_bin" -l "$output/prisma8/Account.php"
"$php_bin" -l "$output/prisma8/Marker.php"
PRISMAX_DOCTRINE_GENERATED="$output/prisma8" "$php_bin" "$fixture/vendor/bin/phpunit" \
  --do-not-cache-result --bootstrap "$fixture/vendor/autoload.php" "$fixture/prisma8/DoctrineSqliteTest.php"

reject() {
  local name=$1 reason=$2 status=0
  node dist/cli.js generate --config "$fixture/prisma8/unsupported-$name.config.ts" --generator doctrine \
    --out "$output/rejected-$name" >"$output/$name.stdout" 2>"$output/$name.stderr" || status=$?
  if [[ $status -ne 1 ]] || ! grep -Fq "$reason" "$output/$name.stderr" || [[ -e "$output/rejected-$name" ]]; then
    cat "$output/$name.stderr" >&2
    echo "Expected fail-closed Prisma 8 Doctrine generation for unsupported $name" >&2
    exit 1
  fi
  echo "PASS: Prisma 8 Doctrine rejected $name before writing output"
}

reject default 'unsupported Prisma 8 default'
reject relation 'relations are not supported by the initial Prisma 8 bridge'
