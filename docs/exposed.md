---
title: JetBrains Exposed SQLite adapter
tags: [prismax, guide]
---

# JetBrains Exposed SQLite adapter

```sh
prismax generate --adapter exposed --schema schema.prisma --out src/main/kotlin
prismax generate --generator exposed --config prisma.config.ts --out src/main/kotlin
```

This target is **SQLite only**. It emits Kotlin Exposed DSL `Table`
objects with typed columns, explicit names, nullable fields and one
String/Int/BigInt primary key per table. Numeric ID `autoincrement()` is
supported. Generated Kotlin properties use a `column_` prefix without changing
the physical SQLite name.

Unsupported providers, composite IDs, unrecognized types, native types,
ambiguous names, defaults other than ID autoincrement, and `@updatedAt`
produce diagnostics. On the legacy schema path, relations, unique constraints
and indexes are omitted with diagnostics; supported scalar foreign-key columns
remain mapped. The Prisma 8 contract bridge rejects unsupported associations
and constraints before generation. This is the Exposed SQL DSL, not DAO
generation or a migration tool. See [[prisma8|Prisma 8 contract generation]].

Run `mise exec -- pnpm check:exposed` with the repository's pinned JDK and Gradle.
The fixture checks that legacy schema input and official Prisma 8 SQLite contract
emission generate the same supported Kotlin definitions, regardless of column order. JUnit runs the generated tables with
Kotlin 2.5.0, Exposed 1.6.2 and SQLite JDBC 3.55.0.0; separate JDBC DDL creates
a temporary database before CRUD. The test reads before and after update, checks
one mapped physical name independently, and confirms both rows are gone after
deletion. Separate official contract cases reject a default the bridge cannot
preserve and a composite key the adapter cannot represent. JVM dependencies are
fixture-only.
