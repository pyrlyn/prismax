---
title: Ktorm SQLite adapter
tags: [prismax, guide]
---

# Ktorm SQLite adapter

Generate Ktorm table definitions for an existing SQLite database:

```sh
prismax generate --config prisma.config.ts --generator ktorm --out src/main/kotlin
```

The first slice preserves mapped names, String/Int/Boolean/Float column
types, and one required assigned Int key. It rejects other providers,
associations, additional constraints, defaults and unsupported fields without
emitting partial tables. It does not create or migrate a database.
See [[prisma8|Prisma 8 contract generation]].

After building Prismax, run `mise exec -- bash scripts/check_ktorm.sh` to
generate and compile the fixture and exercise Ktorm 4.2.1 CRUD and deletion
absence against an independently created SQLite database. The fixture uses
Kotlin 2.5.0/JUnit and the JDK and Gradle pinned in mise.
