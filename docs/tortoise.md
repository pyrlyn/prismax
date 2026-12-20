---
title: Tortoise ORM adapter (SQLite)
tags:
  - prismax
  - guide
---

# Tortoise ORM adapter (SQLite)

```sh
prismax generate --config prisma.config.ts --generator tortoise --out generated
```

The [[prisma8|Prisma 8 bridge]] emits decorator-free Python `Prisma<Model>`
classes in `models.py`. Register the module when initializing Tortoise; the
generated code does not open a connection or run migrations. The adapter
preserves mapped table/column names, nullability, supported primitive fields,
and an explicit integer primary key with optional Int autoincrement.

Compound keys, explicit indexes, relations, enum fields, unsupported scalar
types, custom key constraint names, and defaults other than Int autoincrement
are rejected. This is SQLite-only, not a claim of other Tortoise dialect support.
CI uses Tortoise ORM 1.1.9 and pytest to check generated models against independently
created DDL in a disposable SQLite file.
