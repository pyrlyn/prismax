---
title: MyBatis-Plus adapter
tags: [prismax, reference]
---

# MyBatis-Plus adapter

```sh
prismax generate --adapter mybatis-plus --schema schema.prisma --out src/main/java
```

For a PostgreSQL contract from the official Prisma 8 CLI:

```sh
prismax generate --config prisma.config.ts --generator mybatis-plus --out src/main/java
```

Each accepted model emits a Java entity and a typed `BaseMapper<Entity>`
interface in `prismax.generated.mybatis`. Every file starts with the generated-code warning.
They are plain Java with
[MyBatis-Plus annotations](https://baomidou.com/en/reference/annotation/);
no Spring, reflective Prisma runtime or database connection is used to
generate sources.

This first slice maps supported scalar fields, validated physical table and
column names, and a single assigned String/Int/BigInt ID or numeric
`autoincrement()` ID. Delimiters follow the selected provider. Ambiguous
names, composite keys, provider-native types, unsupported types/defaults
and `@updatedAt` report diagnostics instead of emitting broken entities.
Association methods are not emitted; supported scalar foreign keys remain.
Indexes, uniqueness and database constraints are not generated. Keep Prisma
migrations authoritative. MyBatis-Plus owns runtime null-write strategy;
these entities do not reproduce Prisma Client update semantics.

## Verification

```sh
mise exec -- pnpm build
mise exec -- bash scripts/check_mybatis_plus.sh
PRISMAX_MYBATIS_POSTGRES_PORT=5432 mise exec -- bash scripts/check_mybatis_plus.sh --prisma8
```

Both fixtures compile the generated sources with Java `--release 17`, using
the JDK 21 and Gradle 9.9.4 pins in [`mise.toml`](../mise.toml).
The legacy check runs the existing H2 in-memory probe. The Prisma 8 check
uses [MyBatis-Plus 3.5.19](https://github.com/baomidou/mybatis-plus/releases/tag/v3.5.19)
and JUnit on the disposable PostgreSQL 17 loopback service defined in CI.
It verifies mapped identifiers in explicit `public`, generated and assigned
identities, independent DDL, create/read/update/reread, the typed
`deleteById(entity)` operation and absence after deletion. It rolls all
changes back. Run only on a dedicated `prismax_e2e` fixture database.
The checked [Gradle lockfile](../test/fixtures/mybatis-plus/gradle.lockfile)
pins the dependencies; no JDBC drivers ship with the generator.

See [[prisma8|the Prisma 8 contract bridge]] for import limits. The H2 probe
and the PostgreSQL fixture do not certify other providers or all MyBatis-Plus
convenience methods, migrations or mappings.
