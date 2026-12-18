---
title: Ent Go adapter
tags:
  - prismax
  - reference
---

# Ent Go adapter

Generate [Ent](https://entgo.io/) PostgreSQL schema definitions in an existing Go module:

```sh
prismax generate --adapter ent --schema prisma/schema.prisma --out .
go get -tool entgo.io/ent/cmd/ent@v0.14.6
go tool ent generate ./ent/schema
go test ./...
```

Every `ent/schema/*_schema.go` file starts with the standard Go generated-code warning.
Import `entAdapter` from `prisma-x/adapters/ent` to use it with `generate`. A schema
without a datasource needs the `postgresql` provider override.

## Supported slice

- PostgreSQL, with table and field storage names kept through Ent annotations and storage keys.
  Names are restricted to ASCII SQL identifiers so they can pass through the upstream generator.
- A single required String, Int or BigInt ID. The Go member is always `ID`; the column name is
  kept, and integer IDs increment only when Prisma declares `autoincrement()`.
- String, Boolean, Int, BigInt, Float, DateTime and Bytes; nullable values remain optional.
  Supported defaults are compatible scalar literals and DateTime `now()`. Only Text, VarChar
  and Char are accepted as explicit native types on a String.
- Regular and unique column indexes, with their database names. Single-column one-to-many
  relations targeting the primary key become Ent edges, with their foreign-key column,
  constraint name, requiredness and `ON DELETE` behavior.

An unsupported type, default, identifier or relationship reports an error and produces no
schema files. This includes composite IDs, implicit many-to-many, one-to-one or self
relations, ignored models/fields, native types outside the listed subset, and `@@schema`.
Ent has no corresponding field-edge setting for `ON UPDATE`; the adapter reports a warning
when the database must keep a non-default rule. This is **not a migration converter**.
Keep migration authority with Prisma; do not use Ent to re-create an existing database from
these definitions.

## Verification

```sh
pnpm build
python3 -B scripts/check_ent.py
```

The fixture runs the official v0.14.6 generator and compiles/tests its output in a temporary Go
module with checked-in checksums. It checks Ent's table, column, type, index, default and
relationship metadata without starting PostgreSQL. It was verified on Go 1.26.12 with Ent's
unmodified module dependencies.
