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

For a PostgreSQL contract read by the official Prisma 8 CLI, use:

```sh
prismax generate --config prisma.config.ts --generator ent --out .
go tool ent generate --feature sql/schemaconfig ./ent/schema
go test ./...
```

Install the Ent tool in your Go module as in the first example. Use Ent's
[schema-config feature](https://entgo.io/docs/multischema-migrations/#controlling-the-ent-client)
for explicit `public` (including the output from Prisma 8). It applies the generated
SQL schema annotation when Ent queries; the implicit namespace is unchanged for legacy inputs.
See [[prisma8|Prisma 8 CLI setup]] for the pinned Prisma versions and contract limits.

Every `ent/schema/*_schema.go` file starts with the standard Go generated-code warning.
Import `entAdapter` from `prisma-x/adapters/ent` to use it with `generate`. A schema
without a datasource needs the `postgresql` provider override.

## Supported slice

- PostgreSQL, with table and field storage names kept through Ent annotations and storage keys.
  The default PostgreSQL namespace and explicit `public` are accepted. Names are
  restricted to ASCII SQL identifiers so they can pass through the upstream generator.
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
relations, ignored models/fields, native types outside the listed subset, and non-public namespaces.
Ent has no corresponding field-edge setting for `ON UPDATE`; the adapter reports a warning
when the database must keep a non-default rule. This is **not a migration converter**.
Keep migration authority with Prisma; do not use Ent to re-create an existing database from
these definitions.

## Verification

```sh
mise exec -- pnpm build
mise exec -- python3 -B scripts/check_ent.py
mise exec -- python3 -B scripts/check_ent.py --postgres-port "$PGPORT"
```

Both checks run the official Ent v0.14.6 generator and Go tests in a temporary module
with checked-in checksums. The first checks legacy Ent metadata for mapped storage names,
data types, indexes, defaults and relationships without a database. The second uses the
official Prisma 8 CLI and the generated Ent client to create, read, update, read back,
delete and confirm absence in disposable PostgreSQL 17. It verifies explicit schema
qualification even when the search path excludes `public`, and rolls the table back.
Use a local fixture service matching the CI database and role `prismax_e2e`;
never point this test at an existing application database. The Go version is pinned in
[`mise.toml`](../mise.toml).
