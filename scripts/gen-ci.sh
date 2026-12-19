#!/bin/sh
# GitHub executes the materialized YAML. CUE is authoritative.
set -eu
cd "$(dirname "$0")/.."
out=.github/workflows/ci.yml
case "${1:-}" in
  ''|--check) ;;
  *) echo "usage: sh scripts/gen-ci.sh [--check]" >&2; exit 2 ;;
esac
tmp=$(mktemp "${TMPDIR:-/tmp}/prismax-ci.XXXXXX")
trap 'rm -f "$tmp"' EXIT
{
  printf '%s\n' '# Generated from ci/ci.cue by mise run ci:gen. Do not edit by hand.'
  cue export ci/ci.cue --expression workflow --out yaml
} > "$tmp"
if [ "${1:-}" = --check ]; then
  diff -u "$out" "$tmp" || {
    echo "ci.yml is out of date: run mise run ci:gen" >&2
    exit 1
  }
else
  cat "$tmp" > "$out"
fi
