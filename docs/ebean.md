---
title: Ebean SQLite adapter
tags: [prismax, guide]
---

# Ebean SQLite adapter

```sh
prismax generate --config prisma.config.ts --generator ebean --out src/main/java
```

The initial slice targets an existing SQLite database. It emits Java Jakarta
Persistence entities with explicit table and column names and one required
assigned Int ID. String, Int, Boolean and Float fields and nullability are
mapped. Unsupported providers, associations, constraints, defaults and
field types fail without partial output. No migration or DDL is emitted.

Use the [official Ebean Gradle enhancement](https://ebean.io/docs/getting-started/gradle)
before running the generated entities. Build Prismax, then run
`mise exec -- bash scripts/check_ebean.sh` for the pinned Ebean/JUnit test
of Prisma 8 generation, enhancement and CRUD on independent SQLite DDL.
See [[prisma8|Prisma 8 contract generation]] for CLI prerequisites.
