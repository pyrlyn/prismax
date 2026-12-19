---
title: Hibernate adapter
tags: [prismax, reference]
---

# Hibernate adapter

Generate Java entities with field-access Jakarta Persistence 3.2 annotations:

```sh
prismax generate --adapter hibernate --schema schema.prisma --out src/main/java
```

For an official Prisma 8 PostgreSQL contract, use:

```sh
prismax generate --config prisma.config.ts --generator hibernate --out src/main/java
```

The adapter emits one file per supported model under `prismax/generated/`, each
starting with an English generated-code warning.
Its reference runtime is [Hibernate ORM 7.4.18.Final](https://hibernate.org/orm/releases/7.4/).
Java 17 is the source/bytecode floor; the fixtures run on the JDK 21 and Gradle
pins in [`mise.toml`](../mise.toml). Hibernate and the fixture JDBC drivers are
not part of the npm distribution or required during generation.

Supported: required/optional scalar fields, portable single-segment table
and column mappings, a required single String/Int/BigInt ID, and numeric
`autoincrement()` identity IDs. SQL identifiers are quoted by Hibernate to
retain mapped casing and reserved words. Field names that collide after
keyword adjustment, case-folded model/table names, nonportable mapped names,
unsupported/native/composite IDs, provider-specific native types, unsupported
defaults, and `@updatedAt` are diagnosed rather than emitted silently.

This is entity generation, not Prisma schema migration parity. Scalar foreign
keys remain mapped but associations and relation actions are not generated;
composite unique constraints, indexes, and ignored fields/models are separately
diagnosed. Keep Prisma migrations as the source of truth. In Prisma 8 mode,
the [[prisma8|contract bridge]] also limits the imported types and schema features.
The Prisma 8 fixture covers only PostgreSQL `public`: mapped names, nullable
text, booleans and a database-generated BigInt identity.

## Verification

```sh
mise exec -- pnpm build
mise exec -- bash scripts/check_hibernate.sh
PRISMAX_HIBERNATE_POSTGRES_PORT=5432 mise exec -- bash scripts/check_hibernate.sh --prisma8
```

The first command after the build runs the existing legacy-schema H2 round trip.
The Prisma 8 check runs JUnit on a disposable **PostgreSQL 17** service matching
CI's local `prismax_e2e` fixture. JUnit creates the table with independent DDL,
then exercises Hibernate create/read/update/reread/delete and verifies absence.
It rules out accidental default-schema lookup and rolls back the entire table.
See the [Gradle lockfile](../test/fixtures/hibernate/gradle.lockfile) for pinned
runtime and test dependencies. Neither test proves migration or other dialect support.
