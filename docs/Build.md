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
| Node.js | 22 |
| pnpm | 12.3.4 |
| Python | 3.12 |
| Rust | stable |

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

The repository has one workflow, [.github/workflows/publish.yml](../.github/workflows/publish.yml).
It runs when a GitHub release is published or by manual dispatch with an existing tag. It checks
that the tag matches the `package.json` version, runs `pnpm typecheck`, `pnpm test` and
`pnpm build`, then `npm publish --provenance --access public`. Details and the release steps are
in [[publishing|CI and npm publishing]].

> [!note]
> No workflow in this repository runs on pull requests. Run `pnpm typecheck` and `pnpm test`
> locally before opening one.
