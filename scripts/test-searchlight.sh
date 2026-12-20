#!/bin/sh
set -eu
export JULIA_PKG_PRECOMPILE_AUTO=0
julia --startup-file=no --project=test/prisma8-searchlight-e2e -e 'using Pkg; Pkg.instantiate()'
python3 scripts/check_prisma8_searchlight_sqlite.py
