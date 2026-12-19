---
title: Generate from a Prisma 8 contract
tags: [prismax, guide]
---

# Generate from a Prisma 8 contract

Prisma 8 replaced the legacy `generator` block and `prisma generate` with
`prisma contract emit`. Install the Prisma 8 CLI in the project containing
`prisma.config.ts`. Our integration fixture pins the available 8.0.0-rc.45
CLI and the corresponding PostgreSQL layer 8.0.0-rc.29.

```sh
pnpm exec prismax generate --config prisma.config.ts --generator diesel --out generated
```

Prismax runs the project-local official Prisma 8 CLI offline, then translates
the emitted `contract.json` into adapter input. `--generator` selects a
Prismax adapter by name and is an alias for `--adapter`. The existing
`--schema` mode still accepts a legacy Prisma schema file or directory without
requiring the Prisma CLI. The two inputs are mutually exclusive. Neither mode
creates or modifies a database.

The contract bridge covers PostgreSQL public tables and unqualified SQLite tables with mapped
model/column names, supported scalar codecs, nullable fields, IDs, unique
constraints, and autoincrement. It rejects unsupported targets and
representations, including foreign keys, relations, secondary indexes and
other defaults (including client-side execution rules and extension metadata), instead of silently dropping them. This is not general
Prisma 8 adapter coverage. Use a real target database and the target
language's test runner to verify CRUD after generation.

## PostgreSQL end-to-end tests

The dedicated CI job starts a disposable PostgreSQL 17.12 service. To run locally, start a fresh
loopback service using database, role, and password `prismax_e2e` and an empty `public` schema.
Install the PostgreSQL client development library (`libpq-dev` on Debian/Ubuntu), then run:

```sh
mise exec -- pnpm build
mise exec -- python3 scripts/check_prisma8_diesel_postgres.py --port 5432
```

The test runs the published CLI entry point with `--config`, invokes real Prisma 8 contract
emission, compiles the generated Rust, and exercises insert, read, update, reread, and delete.
It deliberately excludes `public` from the search path to verify schema-qualified SQL, and
rolls back all writes and DDL. This test covers the simple `User` contract, not relations or
secondary indexes.

The same service runs the Prisma 8 SQLAlchemy fixture, using pytest
and [hash-pinned dependencies](../test/prisma8-sqlalchemy-e2e/requirements.txt),
before Diesel. It tests the same generated table and rolls back its work; the
Diesel test then independently checks that no public tables survived.

## SQLite end-to-end test (SeaORM)

The SQLite fixture pins Prisma ORM SQLite 8.0.0-rc.29, declares the official
`sqlite3_38` and `sqliteDriver` capabilities, and invokes
`prismax generate --config ... --generator seaorm` before the locked Rust test.
The supported SQLite scalar mappings are Int, BigInt, Float, Boolean, String,
and Bytes. The fixture exercises mapped names, native autoincrement,
composite keys, and nullable values against an isolated in-memory SQLite
database. An official SQLite contract with an unsupported default must be
rejected before any code is written.

```sh
mise exec -- pnpm build
mise exec -- python3 scripts/check_seaorm_models.py --prisma8
```

The existing `--schema` path can be tested with the same script without the
`--prisma8` flag. Neither check modifies a project database.

[[exposed|JetBrains Exposed]] independently exercises the same official SQLite
contract path with generated Kotlin table definitions and JUnit CRUD against
handwritten DDL. Exposed supports only a single primary-key column.

## MongoDB end-to-end test (Mongoose)

The separate Mongoose path recognizes a native MongoDB contract before the SQL guard.
See [[prisma8-mongo|MongoDB contract import]] and [[mongodb-cli-e2e|the installed CLI runtime fixture]].
