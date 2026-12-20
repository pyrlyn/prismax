---
title: sqlc adapter
tags: [prismax, reference]
---

# sqlc adapter

[sqlc](https://sqlc.dev/) compiles developer-written SQL queries into typed
Go methods. It is not an ORM. Generate PostgreSQL analysis inputs from
an [[prisma8|official Prisma 8 contract]]:

```sh
prismax generate --config prisma.config.ts --generator sqlc --out generated
# Place your own named queries in generated/queries.sql.
(cd generated && sqlc compile && sqlc generate)
```

The adapter emits `schema.sql` and `sqlc.yaml` only. The config reads your
`queries.sql` and generates package `db` under `db/` for Go's `database/sql`.
Neither Prismax nor this adapter generates application queries, connects to a
database or applies DDL. `schema.sql` describes tables for sqlc analysis.
It is not a migration or a replacement for your Prisma migrations. Use
`prisma-x/adapters/sqlc` for the library entry point.

The initial slice supports `public` PostgreSQL tables; mapped table,
column and constraint names within the ASCII identifier subset; named
primary keys and unique constraints; text, Boolean, Int, BigInt, Float,
Bytes and JSONB; nullable columns; and numeric identity primary keys.
It rejects unsupported features, including relations, secondary indexes,
native type modifiers, arrays, enums and non-identity defaults, without
emitting partial output. The older `--schema` mode uses the same limited
adapter mapping.

CI uses [sqlc's open-source CLI](https://github.com/sqlc-dev/sqlc), pinned
in [`mise.toml`](../mise.toml). A [fixture](../test/fixtures/sqlc/) provides
test-only SQL, checks `sqlc compile` and `generate`, then runs Go CRUD and
absence checks using independently defined DDL on disposable PostgreSQL.
The fixture SQL is not included in generated output.
