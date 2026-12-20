---
title: EF Core SQLite adapter
tags: [prismax, guide]
---

# EF Core SQLite adapter

Generate entities and a `PrismaxContext` with fluent mappings:

```sh
prismax generate --config prisma.config.ts --generator efcore --out generated
```

Use the official Prisma 8 SQLite facade and supply SQLite DbContext options
to the generated constructor. The adapter targets existing tables, not schema
creation or migrations. It supports portable mapped identifiers, required
and nullable simple scalars, single-column keys and integer identity.
Relations, additional indexes and unique constraints, unsupported types and
other defaults fail without emitting output.

The fixture uses .NET SDK 10.0.405 and locked EF Core SQLite 10.0.16 against
an independently created disposable database. Multiple contexts verify
insert, read, update, reread, delete and absence.
