---
title: jOOQ adapter
tags: [prismax, reference]
---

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

## Official Prisma 8 PostgreSQL gate

`check_jooq.sh --prisma8` uses the official project-local Prisma 8 contract
emitter and the built Prismax CLI, followed by locked OSS jOOQ 3.21.10
DDLDatabase code generation and a typed JUnit fixture against a disposable
PostgreSQL 17 server. Independent temporary-table DDL proves create, read,
update, reread, delete, and absence. Only default `public` metadata is supported;
the fixture explicitly renders unqualified names in an isolated search path.
The metadata SQL is not a production migration. Set
`PRISMAX_JOOQ_POSTGRES_PORT` to the fixture server's loopback port; CI supplies
its ephemeral PostgreSQL service and synthetic credentials. The legacy H2
round trip remains a separate check.
