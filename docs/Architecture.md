---
title: Architecture
tags:
  - prismax
  - architecture
---

# Architecture

prismax is a one-way pipeline from schema text to generated files. Each stage returns plain data
to the next one.

```mermaid
flowchart LR
    S[schema.prisma text] --> P[parser<br>src/parser.ts]
    P <--> W[wasm boundary<br>src/internal/wasm.ts]
    W <--> E[(prisma-schema-wasm engine)]
    P --> R[source scan and recovery]
    R --> A[AST<br>src/ast.ts]
    P --> A
    A --> C[core: buildIr<br>src/core/build.ts]
    C --> I[neutral IR<br>src/core/ir.ts]
    I --> D[Diesel adapter]
    I --> Q[SQLAlchemy adapter]
    D --> O[files + diagnostics]
    Q --> O
    O --> L[CLI<br>src/cli.ts]
```

## Stages

1. **Parser.** `parseSchema` checks the input, lints, validates, then asks the engine for the
   datamodel and the datasource configuration. A failure at any step becomes a `ParseFailure`
   holding a `SchemaError`; nothing throws. See [[parser#How it works]].
2. **Source recovery.** The engine's datamodel omits what Prisma Client does not see. A tolerant
   scanner reads the schema text, and the recovery module rebuilds those entries in the engine's
   own shape. It runs only on schemas the engine has already validated.
3. **AST.** `buildAst` maps the datamodel and the recovered entries to the typed AST and derives
   relations by pairing relation fields.
4. **Core.** `buildIr` is a pure function from the AST to the IR. It resolves Prisma's implicit
   rules: database names, default constraint names, effective referential actions, implicit
   many-to-many join tables, and whether a default is produced by the database or by Prisma
   Client. See [[core-ir#How it works]].
5. **Adapter.** `adapter.generate(ir, options)` returns files and diagnostics. See
   [[adapters#How it works]].
6. **Driver.** `generate(source, adapter, options)` in
   [src/generate.ts](../src/generate.ts) chains the stages. The CLI calls it, prints
   diagnostics and writes the files. See [[cli#How it works]].

## Design decisions

- **The wasm package stays behind one module.** Only
  [src/internal/wasm.ts](../src/internal/wasm.ts) calls `@prisma/prisma-schema-wasm`. The entry
  point says how to load it: `src/engine-node.ts` or `src/engine-web.ts`. In Node.js that happens
  on first use, so importing the library does not instantiate the engine, and it
  turns engine traps into `ENGINE_PANIC` errors. The public entry points export no wasm
  functions or types; `test/public-api.test.ts` and `test/lazy-load.test.ts` check this.
- **Results are values.** Parser functions return `ParseResult<T>`, either
  `{ ok: true, value, warnings }` or `{ ok: false, error }`.
- **The core knows no target.** Core modules never import from `src/adapters`; a test enforces
  it. The SQLAlchemy adapter was added without a change to `src/core`.
- **Adapters own all target knowledge**: type mapping, identifier rules, reserved words and
  naming conventions.
- **Unsupported features are diagnostics.** An adapter reports what it cannot express with a
  severity (`error`, `warning`, `info`) and a stable code. The CLI exits with 1 when any
  diagnostic is an `error`.
- **Ignored parts are kept in the IR.** `@@ignore` models and `@ignore` fields exist in the
  database, so the IR keeps them with `isIgnored`, and each adapter decides what to emit.
- **Output is deterministic.** The same IR gives byte-identical files, which is what makes the
  file snapshots in `test/adapters/__snapshots__/` usable.
- **The engine is the source of truth for tests.** Expectations come from running the pinned
  engine, and the reference fixtures are fetched at the commit that engine build was compiled
  from. See [[reference-tests#How it works]].

The per-module breakdown is in [[Modules]].
