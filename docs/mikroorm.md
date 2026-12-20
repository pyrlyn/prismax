---
title: MikroORM SQLite adapter
tags: [prismax, guide]
---

# MikroORM SQLite adapter

Generate JavaScript EntitySchema mappings for an existing SQLite database:

```sh
prismax generate --config prisma.config.ts --generator mikroorm --out generated
```

Use the official SQLite configuration in [[prisma8|Prisma 8 contract generation]]
or use a legacy SQLite schema with `--schema`. This adapter preserves mapped table
and column names, nullable String/Int/Boolean/Float fields, and one required Int
primary key, with optional numeric auto-increment. It rejects other dialects,
associations, extra constraints, unsupported fields and unsupported defaults
instead of emitting incomplete mappings. It does not create or migrate tables.

The SQLite fixture runs `mise exec -- node --test test/fixtures/mikroorm/crud.e2e.mjs`
after building Prismax. It tests MikroORM 7.2.14 against an independently created
in-memory SQLite table, including update reread and absence after delete.

Unit tests in [test/adapters/mikroorm.test.ts](../test/adapters/mikroorm.test.ts)
snapshot the generated `entities.mjs` and check that each unsupported shape fails
with its diagnostic and no files.
