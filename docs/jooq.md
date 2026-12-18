# jOOQ adapter

```sh
prismax generate --adapter jooq --schema schema.prisma --out generated
```

Emits `schema.sql` and `jooq.xml` for the official
[DDLDatabase](https://www.jooq.org/doc/latest/manual/code-generation/codegen-meta-sources/codegen-ddl/).
Run jOOQ's GenerationTool from that output directory; the configuration
writes Java sources to `build/generated-sources/jooq`. Both input files
carry an English generated-code warning. No database login or license
key is needed with the open-source distribution.

This adapter accepts **PostgreSQL Prisma schemas** and emits a portable
subset for **offline metadata generation**, not PostgreSQL migration DDL.
It preserves simple mapped names and nullability for String, Int, BigInt,
Boolean and Float and handles a single supported primary key, including
numeric identity IDs. It rejects unsafe or ambiguous names, external
schema qualifiers, unsupported native types or defaults, and composite
keys. Indexes, unique constraints and relationship metadata are reported
as omitted; migrations remain the source of truth.

With Java 21 and Gradle 9.9.4 active, run `pnpm check:jooq` from the
project root. Exact JVM tool pins are in `test/fixtures/jooq/mise.toml`.
The fixture uses the open-source `org.jooq` 3.21.10 artifacts to generate
and compile Java, and H2 2.4.240 in local memory to verify mapped
columns/keys and a synthetic round-trip. This is not PostgreSQL
server proof or support for other Prisma providers. JVM dependencies
are fixture-only, not prerequisites for generation.
