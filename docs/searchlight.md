---
title: SearchLight adapter (SQLite)
tags:
  - prismax
  - guide
---

# SearchLight adapter (SQLite)

[Genie.jl](https://github.com/GenieFramework/Genie.jl) is a Julia web framework.
Its [documented ORM is SearchLight.jl](https://learn.genieframework.com/framework/searchlight.jl/docs/),
which uses the separate SearchLightSQLite driver for SQLite.

```sh
prismax generate --config prisma.config.ts --generator searchlight --out generated
```

The [[prisma8|Prisma 8 CLI bridge]] emits `models.jl` with
SearchLight `AbstractModel` types for existing SQLite tables. Import the file in
a SearchLight application; it does not connect to the database or create tables.

SQLite needs an unmapped `id Int @id @default(autoincrement())` and required
String, Int, BigInt or Float columns without defaults. Julia property names use
the physical SQLite column names. Both table and column names must be simple
identifiers. Composite keys, nullable fields, indexes and relations are rejected.
Keyword constructor values are Julia initializers, not database defaults.

The CI fixture pins Julia, SearchLight and SearchLightSQLite, creates its own
SQLite table and exercises CRUD with the generated model.

The tested combination is SearchLight 2.10.0, SearchLightSQLite 2.2.2, and
SQLite.jl 1.8.0. SQLite.jl 1.10.0 and 1.11.0 reject the multi-statement UPDATE
issued by SearchLightSQLite 2.2.2. Keep the fixture manifest for reproducibility.
