---
title: Modules
tags:
  - prismax
  - module
---

# Modules

All source is under [src/](../src). The package entry points are declared in [package.json](../package.json):
the root (`dist/index.js`), `prisma-x/browser` (`dist/browser.js`) and the subpath for each [[adapters|adapter]]. The `prismax` command is `dist/cli.js`.

## Public entry point

[src/index.ts](../src/index.ts) is the entry point for Node.js and
[src/browser.ts](../src/browser.ts) the one for browsers. Both export
[src/api.ts](../src/api.ts), which re-exports the parser functions (`parseSchema`, `validate`,
`getDmmf`), `generate`, everything from the core, `SchemaError`, and the AST, DMMF, diagnostic
and result types. It exports nothing from the wasm package and does not load an adapter.

## Parser

- [src/parser.ts](../src/parser.ts): the pipeline behind `validate`, `getDmmf` and
  `parseSchema`, and the `ParseResult` types. Depends on the wasm boundary, `ast`, `errors` and
  `spans`.
- [src/engine-node.ts](../src/engine-node.ts) and [src/engine-web.ts](../src/engine-web.ts): load
  the engine in Node.js and, with `init`, in a browser.
- [src/internal/terminal.ts](../src/internal/terminal.ts): `stripControlSequences`, for engine
  messages.
- [src/internal/wasm.ts](../src/internal/wasm.ts): the only module that calls
  `@prisma/prisma-schema-wasm`. Exposes `wasmValidate`, `wasmLint`, `wasmGetDatamodel`,
  `wasmGetDmmf`, `wasmGetConfig` and `isWasmLoaded`.
- [src/errors.ts](../src/errors.ts): `SchemaError`, `SchemaErrorCode`, `Diagnostic`,
  `SourceSpan`, `Position`, `Severity`.
- [src/spans.ts](../src/spans.ts): `createSpanMapper`, which turns engine offsets into spans
  with line and column positions.
- [src/dmmf.ts](../src/dmmf.ts): this library's own typings of the engine's DMMF JSON.

Reference: [[parser]].

## AST and source recovery

- [src/ast.ts](../src/ast.ts): the AST types (`SchemaAst`, `Model`, `Field`, `Index`, `Enum`,
  `Relation`, ...) and `buildAst`, which maps the datamodel to the AST and derives relations.
  Depends on `dmmf` and `source-recovery`.
- [src/source-scan.ts](../src/source-scan.ts): `scanSchema` and `scanModels`, a tolerant scanner
  for the `model` and `view` blocks of the schema text. No dependencies.
- [src/source-recovery.ts](../src/source-recovery.ts): `recoverModels`, which turns scanned
  models into datamodel entries for what the engine omits. Depends on `source-scan` and `dmmf`.

Reference: [[parser#How it works]].

## Core

[src/core/](../src/core) is target-neutral and is re-exported from the root entry point through
[src/core/index.ts](../src/core/index.ts).

- [src/core/ir.ts](../src/core/ir.ts): the IR types (`IrSchema`, `IrModel`, `IrField`,
  `IrRelation`, ...).
- [src/core/build.ts](../src/core/build.ts): `buildIr(ast)`. Depends on the AST types and
  the IR types.
- [src/core/adapter.ts](../src/core/adapter.ts): the `Adapter`, `AdapterOptions`,
  `AdapterOutput`, `AdapterDiagnostic` and `GeneratedFile` types, the `DiagnosticBag` class,
  `formatDiagnostic` and `findRelation`.
- [src/core/names.ts](../src/core/names.ts): `splitWords`, `toSnakeCase`, `toCamelCase`,
  `toPascalCase`.
- [src/core/views.ts](../src/core/views.ts): `skipViews`, which removes views from an IR.

Reference: [[core-ir|Core IR]].

## Adapters

- [src/adapters/index.ts](../src/adapters/index.ts): the built-in `adapters` registry, used by the CLI.
- [src/adapters/shared.ts](../src/adapters/shared.ts): helpers used by multiple adapters: `claim`,
  `identifier`, `columnFields`, `docLines`, `generatedBy`.
- [src/adapters/diesel/index.ts](../src/adapters/diesel/index.ts): `dieselAdapter`. Type mapping
  per backend is in [src/adapters/diesel/types.ts](../src/adapters/diesel/types.ts)
  (`mapScalarType`, `requiredFeatures`). Reference: [[diesel|Diesel adapter]].
- [src/adapters/sqlalchemy/index.ts](../src/adapters/sqlalchemy/index.ts): `sqlalchemyAdapter`.
  Type mapping per dialect is in
  [src/adapters/sqlalchemy/types.ts](../src/adapters/sqlalchemy/types.ts) (`mapScalarType`).
  Reference: [[sqlalchemy|SQLAlchemy adapter]].
- [src/adapters/gorm/index.ts](../src/adapters/gorm/index.ts): `gormAdapter`, typed Go models
  for SQLite. Reference: [[gorm|GORM adapter]].

Adapters depend on the core (`adapter`, `ir`, `names`) and can use `shared`. The contract and the
steps to add one are in [[adapters]].

## Driver and CLI

- [src/generate.ts](../src/generate.ts): `generate(source, adapter, options?)` runs
  `parseSchema`, `buildIr` and the adapter, and keeps the parser's warnings in the result.
- [src/cli.ts](../src/cli.ts): `runCli(args, io)` and the `prismax` entry script. Depends on the
  adapter registry, `generate` and `formatDiagnostic`. Reference: [[cli|CLI]].

## Scripts

Python scripts in [scripts/](../scripts), each with tests in `scripts/tests/`:

- `copy_prisma_tests.py`: fetches Prisma's schema test suites into `tests-reference/`. See
  [[reference-tests|Reference tests]].
- `compile_check_diesel.py`: runs `cargo check` on the Diesel code generated for the fixtures.
  See [[diesel#Testing]].
- `check_sqlalchemy_models.py`: imports and exercises the generated SQLAlchemy models. See
  [[sqlalchemy#Checking with real SQLAlchemy]].
- `check_gorm.py`: compiles and tests generated Go models with GORM and disposable SQLite, through the legacy schema and Prisma 8 CLI paths.
  See [[gorm#Verification]].

## Tests

[test/](../test) holds the vitest suites, the schema fixtures in `test/fixtures/` and the adapter
file snapshots in `test/adapters/__snapshots__/<adapter>/<fixture>/`. Commands are in [[Build]].
