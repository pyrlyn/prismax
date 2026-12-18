# JetBrains Exposed adapter

```sh
prismax generate --adapter exposed --schema schema.prisma --out src/main/kotlin
```

This target is **SQLite only**. It emits one Kotlin Exposed DSL `Table`
object per supported model in `prismax.generated.exposed`, with typed
columns, explicit names, nullable fields and a single String/Int/BigInt
primary key. Numeric `autoincrement()` IDs are supported. Generated Kotlin
properties use the `column_` prefix to avoid Kotlin keywords and inherited
`Table` members without changing the physical SQLite name.

Unsupported providers, composite keys, unrecognized types, native types,
ambiguous names, defaults other than ID autoincrement, and `@updatedAt`
produce diagnostics. Relations are omitted while supported scalar foreign-key
fields remain mapped. Unique constraints and indexes are not generated; use
Prisma migrations for the database schema. This is the Exposed SQL DSL, not
DAO generation or migration parity.

Run `pnpm check:exposed` with Java 21 and Gradle 9.9.4. The fixture compiles
actual generated Kotlin using Kotlin 2.5.0, then creates, writes and queries
the tables with [Exposed 1.6.2](https://www.jetbrains.com/help/exposed/adding-dependencies.html)
and SQLite JDBC 3.55.0.0 in memory. The JVM packages are fixture-only.
