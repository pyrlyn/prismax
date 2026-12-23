---
title: Swift Fluent adapter
tags:
  - prismax
  - reference
---

# Swift Fluent adapter

```sh
prismax generate --adapter fluent --schema schema.prisma --out Sources/App/Models
```

The adapter currently accepts **SQLite Prisma schemas only** and emits one Swift
Fluent model per supported table. Models use `FluentKit`, the model layer
[re-exported by Vapor Fluent](https://github.com/vapor/fluent). The Prisma schema
parser and generator do not need a Swift runtime. Add the generated files to
a Swift target consuming `FluentKit`; the actual application selects its own
SQLite database connection and manages migrations.

Supported mappings include String, Int, BigInt, Float and Boolean, required and
optional fields, quoted-style physical names with ordinary letters/digits/underscore
and hyphen, and a single String/Int/BigInt ID. Ordinary properties receive the
`column_` prefix; Fluent's `id` is mapped to the physical Prisma primary-key
column. Numeric `autoincrement()` is database-generated; an ID without a default
is assigned by the caller. All files carry an English generated-code warning.

Unsupported providers, compound keys, ambiguous names, native types, unsupported
defaults and `@updatedAt` produce diagnostics. No Fluent relationship wrappers,
indexes, unique constraints or migration DDL are generated. Supported scalar
foreign-key columns remain mapped. Keep Prisma migrations as the source of truth.

## Verification

`pnpm check:fluent` compiles the actual generated Swift files and uses FluentKit
1.57.0 and FluentSQLiteDriver 4.9.0 (including the committed SwiftPM lockfile) to persist and reload synthetic data in
in-memory SQLite. The fixture tests assigned and database-generated IDs, nullable
columns and mapped table/column names. The reference toolchain is Apple Swift 6.4.4
(`swiftlang-6.4.4.3.6`) on macOS arm64. Set `SWIFT` to select that compiler
without changing any global aliases. No HTTP server, external database or
database credentials are involved. See [[Build]] and [[adapters]].
