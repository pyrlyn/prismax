# Hibernate adapter

Generate Java entities with field-access Jakarta Persistence 3.2 annotations:

```sh
prismax generate --adapter hibernate --schema schema.prisma --out src/main/java
```

The adapter emits one file per supported model under `prismax/generated/`.
Its reference runtime is [Hibernate ORM 7.4.18.Final](https://hibernate.org/orm/releases/7.4/).
Java 17 is the source/bytecode floor; the isolated fixture can run on JDK 21
with Gradle 9.9.4. The fixture uses only Hibernate and in-memory H2; neither
is part of the npm distribution or required during generation.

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
diagnosed. Keep Prisma migrations as the source of truth. The fixture checks
one H2 round trip; it does not certify every dialect, native type or migration.

Run `mise exec -- pnpm check:hibernate` with Java/Gradle available.
