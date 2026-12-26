---
title: Build and test
tags:
  - prismax
  - guide
---

# Build and test

## Toolchain

[mise.toml](../mise.toml) pins the development toolchain:

| Tool | Version |
| --- | --- |
| Node.js | 22.23.4 |
| pnpm | 12.3.4 |
| Python | 3.12.15 |
| Rust | 1.100.1 |
| CUE | 0.18.0 |

`package.json` declares `engines.node >= 20`. Python is used only by the scripts in `scripts/`,
and Rust only by the optional Diesel compile check. The dependency versions (`typescript`,
`vitest`, `@types/node` and the pinned `@prisma/prisma-schema-wasm`) are exact in
[package.json](../package.json).

## Commands

All commands are scripts in `package.json`.

```sh
pnpm install
pnpm build             # tsc -p tsconfig.build.json, output in dist/
pnpm typecheck         # tsc --noEmit (strict), covers src, test and vitest.config.ts
pnpm test              # vitest run, test/**/*.test.ts
pnpm test:py           # python3 -m pytest scripts/tests -q
pnpm compile-check     # pnpm build, then scripts/compile_check_diesel.py
pnpm check:sqlalchemy  # pnpm build, then scripts/check_sqlalchemy_models.py
```

- `pnpm compile-check` exits 0 with a message when `cargo` is not installed.
- `pnpm check:sqlalchemy` exits 0 with a message when SQLAlchemy 2 is not installed.
- The Python tests are `unittest`-based, so `python3 -m unittest discover -s scripts/tests` runs
  them without pytest.

There is no separate lint script; `pnpm typecheck` is the static check.

## Test layout

| Path | Covers |
| --- | --- |
| `test/parser.test.ts`, `test/ast.test.ts`, `test/source-recovery.test.ts` | [[parser#Testing\|Parser, AST and source recovery]] |
| `test/core/` | [[core-ir#Testing\|Core IR and name helpers]] |
| `test/adapters/` | [[adapters#Testing\|Adapter snapshots and edge cases]] |
| `test/cli.test.ts` | [[cli#Testing\|CLI]] |
| `test/reference/` | [[reference-tests\|Cases ported from Prisma's validation suite]] |
| `test/public-api.test.ts`, `test/lazy-load.test.ts` | Public surface and lazy wasm loading |
| `scripts/tests/` | The Python scripts, without network |

Accept changed adapter snapshots with `pnpm vitest run test/adapters -u` after reviewing the diff.

## CI and release

[CI](../.github/workflows/ci.yml) runs on main pushes and once per pull request, when it is opened,
reopened or marked ready for review. Drafts and later pushes start nothing: comment `/ci` or
`run ci` on the pull request to run it for the last commit. The drift check and the typecheck run
first, then all test jobs, and the first failure stops the rest. The jobs run on GitHub-hosted Linux
runners using the same pinned [mise tools](../mise.toml) as local development. It checks types, runs Vitest and the Python harness unit tests, builds the package,
compile-checks generated Diesel fixtures, checks generated models with real SQLAlchemy, and runs
`npm pack --dry-run --ignore-scripts` after the build. The fixture commands use local data; no live
database, npm credentials, or publication is required. CI verifies that Cargo and SQLAlchemy
are installed because the standalone fixture scripts intentionally skip when a prerequisite is missing.

Edit the authoritative [CUE source](../ci/cue), then run `mise run ci:gen` and commit the
updated YAML. `mise run ci:check` verifies the YAML has no drift; CI runs this check too. The shared
rules come from [pyrlyn/ci](https://github.com/pyrlyn/ci); `bash ci/cue/gen.sh update` takes the newest.

[Publishing](../.github/workflows/publish.yml) is separate: only a published GitHub release or
manual dispatch with an existing tag can publish to npm. See [[publishing|CI and npm publishing]].
