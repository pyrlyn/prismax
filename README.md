> [!WARNING]
> **In development.** This project has no stable release yet.

<h1><picture><source media="(prefers-color-scheme: dark)" srcset="assets/logo-dark.svg"><img src="assets/logo.svg" width="32" height="32" align="absmiddle" alt=""></picture> PrismaX</h1>

Generates ORM code for other ecosystems from [Prisma](https://www.prisma.io/) schemas: Rust, Python,
Go, TypeScript and JavaScript, Java, Kotlin, C#, PHP, Ruby, Swift and Julia, including
[Diesel](docs/diesel.md), [SQLAlchemy 2.0](docs/sqlalchemy.md), [GORM](docs/gorm.md),
[Drizzle](docs/drizzle.md), [Hibernate](docs/hibernate.md) and [EF Core](docs/efcore.md).
The [adapter table](docs/adapters.md) lists every adapter in this source tree.
Schemas are parsed by the official Rust engine compiled to WebAssembly
([`@prisma/prisma-schema-wasm`](https://www.npmjs.com/package/@prisma/prisma-schema-wasm),
pinned to `8.1.0-2.59be4fda12412a79eeb9c2ae727b6aa723593323`), so validation matches Prisma.

## Install

[View the source on GitHub](https://github.com/pyrlyn/prismax). The planned npm package
`prisma-x` is not published, and there is no GitHub Release yet. Build the CLI or library from
the current development checkout; see [source build](#build-from-source).

## Usage

```sh
prismax generate --adapter diesel --schema prisma/schema.prisma --out src/db        # schema.rs, models.rs
prismax generate --adapter sqlalchemy --schema prisma/schema.prisma --out app/db    # models.py
prismax generate --adapter diesel --schema prisma --out src/db                     # multi-file schema
```

Using an existing Prisma 8 config? Run `prismax generate --config prisma.config.ts --generator diesel --out src/db`.
The [Prisma 8 guide](docs/prisma8.md) lists the tested adapters, database dialects and Node.js requirements.

As a library:

```ts
import { generate, parseSchema, buildIr, formatDiagnostic } from 'prisma-x';
import { dieselAdapter } from 'prisma-x/adapters/diesel';

const result = generate(source, dieselAdapter);
if (result.ok) {
  for (const file of result.value.files) console.log(file.path);
  for (const d of result.value.diagnostics) console.warn(formatDiagnostic(d));
} else {
  console.error(result.error.code, result.error.spans);
}

const ast = parseSchema(source); // typed AST, or a SchemaError with source spans
```

## Architecture

```
schema.prisma -> parser (wasm wrapper) -> AST -> core: buildIr -> neutral IR -> adapter -> files + diagnostics
```

```
src/api.ts               public API: parser functions, SchemaError, AST/DMMF types, core
src/index.ts             entry point for Node.js  (engine-node.ts loads the engine on first use)
src/browser.ts           entry point for browsers (engine-web.ts loads the engine with init)
src/parser.ts            pipeline: input check -> lint -> validate -> extract -> Result
src/ast.ts               AST types + datamodel -> AST mapping (relations derived here)
src/source-scan.ts       tolerant scanner for model/view blocks of the schema text
src/source-recovery.ts   rebuilds what the engine omits: @@ignore models, @ignore and Unsupported fields, FK names
src/internal/wasm.ts     the only module that calls the wasm package
src/core/                neutral IR (ir.ts), AST -> IR (build.ts), Adapter contract (adapter.ts), names
src/adapters/diesel/     Diesel 2 adapter      (entry point prisma-x/adapters/diesel)
src/adapters/sqlalchemy/ SQLAlchemy 2.0 adapter (entry point prisma-x/adapters/sqlalchemy)
src/generate.ts          parse -> IR -> adapter in one call
src/cli.ts               the prismax command
scripts/                 Prisma reference test fetcher, Diesel compile check, SQLAlchemy check (Python)
```

- The core resolves Prisma's semantics: database names, default constraint names, effective
  referential actions, implicit many-to-many join tables and client-side versus database defaults.
  It knows nothing about any target.
- Adapters map the IR to their target. They report what they cannot express as diagnostics
  instead of throwing.
- The wasm package never crosses the public boundary; tests enforce this and the core/adapter
  separation.

Docs:

- [documentation map](docs/Home.md)
- [parser](docs/parser.md)
- [core IR](docs/core-ir.md)
- [adapters](docs/adapters.md)
- [Diesel](docs/diesel.md)
- [SQLAlchemy](docs/sqlalchemy.md)
- [CLI](docs/cli.md)
- [Prisma 8 contract generation](docs/prisma8.md)
- [Ktorm SQLite adapter](docs/ktorm.md)
- [reference tests](docs/reference-tests.md)

## Build from source

Use [mise](https://mise.jdx.dev/) to install the tools pinned in [`mise.toml`](mise.toml).
The source checkout includes Prisma 8 test dependencies, so use the pinned Node.js 22.23.4 rather
than the package's Node.js 20+ baseline. See the [Prisma 8 guide](docs/prisma8.md) for `--config`
runtime requirements.

```sh
mise install
mise exec -- pnpm install --frozen-lockfile
mise exec -- pnpm build
mise exec -- node dist/cli.js --help
```

## Test

```sh
pnpm typecheck       # tsc --noEmit (strict)
pnpm test            # vitest: parser, AST, core, adapters (file snapshots), CLI, reference cases
pnpm test:py         # pytest for scripts/ (no network)
pnpm compile-check   # optional: cargo check the generated Diesel code (skips without cargo)
pnpm check:sqlalchemy  # optional: import, configure and create the generated SQLAlchemy models
                       # (skips without SQLAlchemy 2)
```

## CI and publishing

The verification workflow in [`.github/workflows/ci.yml`](.github/workflows/ci.yml) is
generated from [`ci/cue`](ci/cue), with the shared rules of [pyrlyn/ci](https://github.com/pyrlyn/ci). The separate [publishing workflow](.github/workflows/publish.yml)
handles npm releases with provenance. See [publishing](docs/publishing.md) for details.

## Roadmap

- [x] Typed wrapper over the wasm engine: `parseSchema`, `validate`, `getDmmf`, `SchemaError`
- [x] Typed AST with indexes, `@map`, documentation and recovered `Unsupported(...)` fields
- [x] Custom foreign-key names (`@relation(map: ...)`), `@@ignore` models and `@ignore` fields,
      recovered from the schema text
- [x] Neutral core IR and `Adapter` interface
- [x] Diesel output from standalone schemas, compile-checked with `cargo check`
- [x] SQLAlchemy 2.0 adapter, checked with real SQLAlchemy (`configure_mappers`, `create_all`)
- [x] `prismax generate` CLI
- [x] Behavioral tests ported from Prisma's validation suite
- [x] Multi-file schemas: directory input and named-file library APIs
- [x] Supported MongoDB embedded documents via the Mongoose adapter
- [x] Views: Diesel and SQLAlchemy generate them, other adapters skip and report them
- [x] Generate from supported Prisma 8 contracts with `prismax generate --config`
- [ ] Legacy pre-v8 `generator` block integration (not used by Prisma 8)
- [x] Browser build: `prisma-x/browser`, with the engine loaded by `init`

## Limitations

- Synchronous. In a browser, wait for `init` first; the CLI and Prisma 8 contracts need Node.js.
- Single-string calls report `fileName: "schema.prisma"`; the named-file APIs preserve each supplied path.
  Directory input recursively reads regular `.prisma` files in path order without following nested symlinks.
- Generated code covers the data model, not migrations. `relationMode = "prisma"` and index
  details beyond fields and names are not visible to adapters. See each adapter's doc for
  target-specific limitations (for example, Diesel's one `joinable!` per table pair, and SQLite
  `DateTime` storage).
- `@@ignore` models and `@ignore` fields are kept where the output describes the database and
  left out where it mirrors Prisma Client. A Diesel `table!` needs a primary key, so an ignored
  model without one is skipped there, with a warning.
- `getDmmf` returns the full DMMF, which is large (about 35 MB of JSON for 500 models).
  `parseSchema` uses the much smaller datamodel-only call.
- Engine bug in the pinned build: `getDmmf` panics on a model name whose *first* character is
  non-ASCII (e.g. `Ünï`). It is reported as `ENGINE_PANIC`; `parseSchema` and `validate` are not affected.
