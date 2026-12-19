---
title: TypeORM adapter (SQLite)
tags:
  - prismax
  - guide
---

# TypeORM adapter (SQLite)

```sh
prismax generate --adapter typeorm --schema schema.prisma --out generated
```

For a supported Prisma 8 SQLite contract, use the official project-local CLI via
[[prisma8|the Prisma 8 command bridge]]:

```sh
prismax generate --config prisma.config.ts --generator typeorm --out generated
```

The generated `entities.ts` exports one decorator-free `entity_<PrismaModel>`
per model. Use them in a TypeORM DataSource's `entities` option. TypeORM and
your SQLite driver belong in the consuming application; they are not
runtime dependencies of the generator. Vitest exercises TypeORM 1.1.4
with SQL.js 1.17.0 (SQLite compiled to WebAssembly; no native addon) using both
an in-memory legacy fixture and a disposable SQLite file for Prisma 8 CRUD.
TypeORM's own Node requirement is separate from Prismax's runtime minimum.

The adapter preserves Prisma field names as entity properties and
`@map`/`@@map` names as database identifiers. The supported slice includes
SQLite text, Boolean, integer, real, datetime and blob columns; explicit
nullability; single and ordered composite primary keys; single integer
`autoincrement()`; `now()` on DateTime; and verified scalar defaults. The Prisma 8
path is further limited by the SQLite bridge: text, Boolean, Int, real and blob
columns, nullable values, ordered keys and incrementing Int IDs are tested here.
BigInt is not supported by this adapter.

Relations, explicit schemas, non-SQLite providers, secondary/unique
indexes, unsupported scalar types/defaults, custom primary-key names
and `@updatedAt` fail closed with diagnostics and no generated file.
This adapter does not perform migrations or connect to your database.

Programmatic users can import `typeormAdapter` from
`prisma-x/adapters/typeorm`. See [TypeORM EntitySchema documentation](https://typeorm.io/docs/entity/separating-entity-definition/).
