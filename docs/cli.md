---
title: CLI
tags:
  - prismax
  - reference
---

# CLI

`prismax` generates code from a Prisma schema with one of the [[adapters]].

```
prismax generate (--adapter <name> | --generator <name>) (--schema <file|dir> | --config <file>) (--out <dir> | --dry-run)

Options:
  --adapter <name>    output target
  --generator <name> alias for --adapter
  --schema <file|dir> Prisma schema file or directory; no Prisma CLI needed
  --config <file>     emit a Prisma 8 contract using this config
  --out <dir>         output directory (required unless --dry-run is set)
  --provider <name>   override the datasource provider in --schema mode only
  --dry-run           print the generated files to stdout instead of writing them
  -h, --help          show help
```

GitHub `main` includes `diesel`, `drizzle`, `ent`, `mongoose`, `peewee`, `seaorm` and `sqlalchemy`.
For an installed copy, run `prismax generate --help` to see that version's actual adapter list.
See [[adapters]] for adapter limits and [[prisma8|Prisma 8 contract generation]] for verified
`--config` combinations. The two input modes are mutually exclusive. If both `--adapter` and
`--generator` are supplied, they must select the same adapter.

Examples:

```sh
prismax generate --adapter diesel --schema prisma/schema.prisma --out src/db
prismax generate --adapter sqlalchemy --schema prisma/schema.prisma --out app/db
prismax generate --adapter diesel --schema schema.prisma --provider sqlite --dry-run
prismax generate --adapter diesel --schema prisma --out src/db
prismax generate --config prisma.config.ts --generator diesel --out src/db
```

## How it works

`src/cli.ts` uses Commander to parse options and reject unknown flags. Both input modes build the
IR and run the selected adapter.

- With `--schema`, a directory is scanned recursively for regular `.prisma` files, sorted by
  relative path. Nested symlinks and other files are ignored. An empty directory is an input error.
  The files are validated together by the Prisma engine.
- With `--config`, Execa invokes the official Prisma CLI installed in the project containing
  the config, under the same Node.js executable as Prismax. Prismax reads the emitted contract,
  whose provider cannot be overridden.

- **Streams.** Generated files (with `--dry-run`, as `==> path <==` sections) and `wrote <path>`
  lines go to stdout. Everything else goes to stderr:
  - schema errors, as `schema.prisma:line:column: error: message`
  - schema warnings, in the same format
  - directory input shows the actual file for each diagnostic
  - adapter diagnostics, as `severity[CODE] Model.field: message`
- **Exit codes:**

  | Code | When |
  | --- | --- |
  | 0 | Files generated. Warnings and info diagnostics do not change the exit code |
  | 1 | Invalid or unreadable input, Prisma contract emission or conversion failure, a write failure, or any adapter `error` diagnostic |
  | 2 | Usage error: an unknown command, option or adapter, a missing required option, or incompatible options |

  On a schema or contract input error nothing is written. On adapter errors the files that could be generated are
  still written, so you can inspect them.
- **Files** are written under `--out` and existing files are overwritten. Paths that would
  escape the output directory are refused.
- `runCli(args, io)` is exported for in-process use and tests. It takes `{ stdout, stderr, cwd }`
  and returns the exit code instead of exiting.

## Enabling and disabling

The package declares `"bin": { "prismax": "./dist/cli.js" }`.

```sh
pnpm build
node dist/cli.js generate --adapter diesel --schema schema.prisma --out out   # from this repository
pnpm link --global && prismax --help                                          # as a command
```

The CLI is separate from the library: importing `prisma-x` never runs it. It only runs when
`dist/cli.js` is the entry script. To disable an adapter in the CLI, remove it from
`src/adapters/index.ts`.

## Testing

```sh
pnpm vitest run test/cli.test.ts test/multi-file.test.ts
```

`test/cli.test.ts` runs `runCli` in-process against temporary directories. It covers help, usage
errors (exit 2), writing files, `--dry-run`, schema errors with positions (exit 1), unreadable
schemas, diagnostics on stderr, adapter errors (exit 1) and `--provider`.

## Limitations

- No `--watch` or legacy generator hook. Invoke `prismax generate --config` directly for Prisma 8;
  a Prisma `generator` block and `prisma generate` do not launch Prismax.
- Stale files from a previous run are not deleted.
