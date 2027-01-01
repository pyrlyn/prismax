---
title: Peewee adapter
tags:
  - prismax
  - guide
---

# Peewee adapter

Generate Python Peewee models from a Prisma schema describing an existing SQLite database:

```sh
prismax generate --adapter peewee --schema schema.prisma --out generated
```

For an existing Prisma 8 SQLite contract, use the project-local official CLI and
[[prisma8|Prisma 8 command bridge]] instead:

```sh
prismax generate --config prisma.config.ts --generator peewee --out generated
```

Call `generated.models.bind_sqlite(peewee.SqliteDatabase("app.sqlite"))` before using the
models. Importing generated code does not open or provision a database. The adapter
uses the existing schema: it does not generate migrations, indexes or constraints
(reported as `OMITTED_INDEX`), relation helpers, defaults (except an auto-incrementing Int ID),
or Prisma Client's `@updatedAt` behavior. Do not use `create_tables()` as a Prisma migration replacement.

Mapped table and column names, nullable values, `String`, `Boolean`, `Int`, `BigInt`,
`Float`, `Bytes`, and single or compound keys made of required Int, BigInt or String
fields are supported. Unsupported types, missing IDs and unsupported identifiers
stop generation rather than silently dropping data columns. Scalar foreign-key
columns remain accessible on their models. Python keywords and names reserved by
Peewee get distinct attributes while keeping their original SQLite column names.

CI builds Prismax and runs pytest against the real generated Python models with the pinned Peewee
fixture against a disposable SQLite database. It covers both the schema path and the
official Prisma 8 contract path. The fixture runs with the Python and
Node toolchains from `mise.toml`.
