---
title: Generate from a Prisma 8 contract
tags: [prismax, guide]
---

# Generate from a Prisma 8 contract

Prisma 8 uses `prisma contract emit` instead of the legacy `generator` block and
`prisma generate`. Install the official CLI and the packages required by your Prisma config
in the project that owns the config. For example, these are the exact tested PostgreSQL versions:

```sh
pnpm add -D --save-exact prisma@8.0.0-rc.45 @prisma/orm-postgres@8.0.0-rc.29
pnpm exec prismax generate --config prisma.config.ts --generator diesel --out generated
```

The Prismax package declares Node.js 20+ for its standalone schema mode. The pinned Prisma 8
CLI requires Node.js `^22.18.0 || ^24.11.0 || >=26.0.0`. CI tests the Prisma 8 path on Node.js
22.23.4 via mise. Other allowed Node.js versions and newer Prisma releases are not covered by that
CI result. Run Prismax itself on a supported Node.js version: it uses the same executable to
invoke the project-local Prisma CLI.

Prismax runs that CLI offline, then translates
the emitted `contract.json` into adapter input. `--generator` selects a
Prismax adapter by name and is an alias for `--adapter`. The existing
`--schema` mode still accepts a legacy Prisma schema file or directory without
requiring the Prisma CLI. The two inputs are mutually exclusive. Neither mode
creates or modifies a database.

## Verified adapter and database combinations

| Adapter | Database used in the Prisma 8 runtime test |
| --- | --- |
| [[diesel|Diesel]] | PostgreSQL 17.12 |
| [[sqlalchemy|SQLAlchemy]] | PostgreSQL 17.12 and MySQL 8.4.13 |
| [[drizzle|Drizzle]] | PostgreSQL 17.12 |
| [[ent|Ent]] | PostgreSQL 17.12 |
| [[hibernate|Hibernate]] | PostgreSQL 17.12 |
| [[seaorm|SeaORM]] | SQLite (in memory) |
| [[peewee|Peewee]] | SQLite (temporary file) |
| [[gorm|GORM]] | SQLite (temporary file) |
| [[typeorm|TypeORM]] | SQLite (temporary file via SQL.js) |
| [[mongoose|Mongoose]] | MongoDB 8.0.40 |

These are the real CRUD tests for the `--config` path in GitHub `main`, not every dialect that
an adapter may accept in standalone `--schema` mode. Run `prismax generate --help` to check which
adapters your installed version includes.

The SQL contract bridge covers PostgreSQL public tables and unqualified SQLite tables with mapped
model/column names, supported scalar codecs, nullable fields, IDs, unique
constraints, and autoincrement. It rejects unsupported targets and
representations, including foreign keys, relations, secondary indexes and
other defaults (including client-side execution rules and extension metadata), instead of silently
dropping them. Individual adapters may support less; for example, Drizzle rejects unique indexes.
The MongoDB contract reader has its own [[prisma8-mongo|supported subset]]. These fixtures do not
imply full Prisma 8 coverage.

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
Diesel test then independently checks that no public tables survived. The same PostgreSQL service
also runs the [[drizzle#Prisma 8 end-to-end proof|Drizzle Vitest fixture]] against an independently
defined public table, and the [[ent#Verification|Ent Go fixture]] against disposable PostgreSQL.

## SQLite end-to-end tests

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

The existing SeaORM `--schema` path can be tested with the same script without the `--prisma8`
flag. The [[peewee|Peewee fixture]] independently runs pytest for both generation routes against
a temporary SQLite file. Neither fixture modifies a project database.

[[exposed|JetBrains Exposed]] independently exercises the same official SQLite
contract path with generated Kotlin table definitions and JUnit CRUD against
handwritten DDL. Exposed supports only a single primary-key column.

## MongoDB end-to-end test (Mongoose)

The separate Mongoose path recognizes a native MongoDB contract before the SQL guard.
See [[prisma8-mongo|MongoDB contract import]] and [[mongodb-cli-e2e|the installed CLI runtime fixture]].

## MySQL end-to-end test (SQLAlchemy)

For MySQL 8.4 use the `@prisma/orm-mysql` 8.0.0-rc.29 facade and enable
`mysql8_4` and `mysqlDriver` in the contract. Generate with
`prismax generate --config prisma.config.ts --generator sqlalchemy --out generated`.
The bridge currently covers unbound tables with signed `Int`, supported `String`
lengths, nullable JSON, mapped names, primary and unique constraints, and autoincrement.
Unsupported adapters, relations, secondary indexes, and unhandled defaults or physical
types fail before output. This is not MySQL support for other Prismax adapters.

In CI the [MySQL fixture](../test/prisma8-mysql-e2e/test_mysql.py) uses an isolated,
digest-pinned Oracle MySQL Community 8.4.13 service. The pinned pytest environment
generates with the official Prisma 8 contract through the Prismax CLI and imports
the SQLAlchemy model. It creates an independent table, verifies insert, read, update,
reread, delete, absence, uniqueness, and cleanup, and checks that unsupported input
writes nothing. To run it with a disposable Oracle MySQL 8.4 service, build with
`mise exec -- pnpm build` and run
`python -m pytest -v test/prisma8-mysql-e2e/test_mysql.py` in a Python 3.12 venv
installed from its hash-pinned `requirements.txt`. Set `PRISMAX_MYSQL_E2E_PORT`
to a non-default loopback port, `PRISMAX_MYSQL_E2E_PASSWORD` to the fixture's root
password, and `PRISMAX_MYSQL_E2E_CA` to its local CA certificate. Never point this
fixture at an existing database server.
