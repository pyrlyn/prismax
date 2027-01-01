---
title: Usage
tags:
  - prismax
  - guide
---

# Usage

## Install

The planned npm package name is `prisma-x` and the command is `prismax`. No npm package or GitHub Release is published yet. [Get the source on GitHub](https://github.com/pyrlyn/prismax), then use the checkout's pinned development tools:

```sh
mise install
mise exec -- pnpm install --frozen-lockfile
mise exec -- pnpm build
mise exec -- node dist/cli.js --help
```

The source checkout uses the pinned Node.js 22.23.4; the planned package baseline is Node.js 20+. See [[Status]] and [[publishing]].

## Command line

```sh
prismax generate --adapter diesel --schema prisma/schema.prisma --out src/db        # schema.rs, models.rs
prismax generate --adapter sqlalchemy --schema prisma/schema.prisma --out app/db    # models.py
prismax generate --adapter diesel --schema schema.prisma --provider sqlite --dry-run
prismax generate --adapter diesel --schema prisma --out src/db                     # multi-file schema
```

| Option | Meaning |
| --- | --- |
| `--adapter <name>` | Select a built-in [[adapters|adapter]]. Required |
| `--schema <file\|dir>` | Prisma schema file or directory of `.prisma` files. Required |
| `--out <dir>` | Output directory, created if missing. Required unless `--dry-run` is given |
| `--provider <name>` | Overrides the datasource provider of the schema |
| `--dry-run` | Prints the generated files to stdout instead of writing them |
| `-h`, `--help` | Shows the help |

Generated files and `wrote <path>` lines go to stdout; schema errors, warnings and adapter
diagnostics go to stderr. The exit code is 0 on success, 1 for an invalid or unreadable schema, a
write failure or any adapter `error` diagnostic, and 2 for a usage error. Full details are in
[[cli|CLI]].

What each adapter emits, and what the consuming Rust crate or Python project needs, is described
in [[diesel#Enabling and disabling]] and [[sqlalchemy#Enabling and disabling]].

## Library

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

For a schema split across files, supply the file contents with distinct logical paths:

```ts
import { generateFromFiles, parseSchemaFiles, type SchemaFile } from 'prisma-x';
import { dieselAdapter } from 'prisma-x/adapters/diesel';

const files: SchemaFile[] = [
  { path: 'schema.prisma', source: datasourceSource },
  { path: 'models/user.prisma', source: userSource },
];
const ast = parseSchemaFiles(files);
const output = generateFromFiles(files, dieselAdapter);
```

Files are processed together in the supplied order. Paths use forward slashes and are relative to
the schema root. The library does not read the filesystem, and diagnostic offsets are relative to
the named file. Use `validateSchemaFiles` for validation only and `getDmmfFromFiles` for full DMMF.

### In a browser

Import from `prisma-x/browser`. It has the same functions and one more, `init`, which loads
Prisma's engine. The engine is one `.wasm` file of about 3 MB. Wait for `init` once; after that
every function works as in Node.js, without `await`.

```ts
import { generate, init } from 'prisma-x/browser';
import { dieselAdapter } from 'prisma-x/adapters/diesel';

await init('/prisma_schema_build_bg.wasm');
const result = generate(source, dieselAdapter);
```

The page must be able to load that file. It is `src/prisma_schema_build_bg.wasm` in the package
`@prisma/prisma-schema-wasm`, and its version must be the one in the `dependencies` of `prisma-x`.
Copy it to the files your server publishes, or let a bundler give you its URL. With Vite, after
you add the package to your own dependencies:

```ts
import engineUrl from '@prisma/prisma-schema-wasm/src/prisma_schema_build_bg.wasm?url';

await init(engineUrl);
```

`init` takes a URL, a `Response`, the bytes of the file or a compiled `WebAssembly.Module`. It
fails when the file cannot be loaded or is another engine. A call before `init` has finished
throws an error that says so.

A page with a Content Security Policy must allow `'wasm-unsafe-eval'` in `script-src`. The command
line and [[prisma8|Prisma 8 contracts]] need Node.js.

### Entry points

| Import | Provides |
| --- | --- |
| `prisma-x` | `parseSchema`, `validate`, `getDmmf`, `generate`, the named-file functions listed above, `buildIr`, the name helpers, `formatDiagnostic`, `findRelation`, `skipViews`, `DiagnosticBag`, `SchemaError` and the AST, DMMF, IR and adapter types |
| `prisma-x/browser` | The same for a browser, and `init` |
| `prisma-x/adapters/diesel` | `dieselAdapter` |
| `prisma-x/adapters/sqlalchemy` | `sqlalchemyAdapter` |

- Every parser function returns a `ParseResult`: check `result.ok` before reading `value` or
  `error`. See [[parser#Result and error types]].
- `generate(source, adapter, options?)` accepts `{ provider }` to override the datasource
  provider, for example for a schema without a datasource.
- To work with the IR directly, call `parseSchema` and then `buildIr`. See
  [[core-ir#Public API]].
- To add an output target, see [[adapters#Writing an adapter]].

## Configuration

There is no configuration file and no environment variable read by the library or the CLI. All
input is the schema text, the adapter and the options above.
