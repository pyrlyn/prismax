# MyBatis-Plus adapter

```sh
prismax generate --adapter mybatis-plus --schema schema.prisma --out src/main/java
```

Each accepted model emits a Java entity and a typed `BaseMapper<Entity>`
interface in `prismax.generated.mybatis`. They are plain Java with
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

`pnpm check:mybatis-plus` compiles the actual generated sources with Java
`--release 17` and exercises them using
[MyBatis-Plus 3.5.19](https://github.com/baomidou/mybatis-plus/releases/tag/v3.5.19)
and H2 2.4.240 in memory. This fixture has no network database, does not
claim runtime parity for other SQL providers, and does not add JVM runtime
dependencies to the generator. Run with Java 21 and Gradle 9.9.4.
