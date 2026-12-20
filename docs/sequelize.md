---
title: Sequelize adapter (SQLite)
tags:
  - prismax
  - guide
---

# Sequelize adapter (SQLite)

```sh
prismax generate --adapter sequelize --schema schema.prisma --out generated
```

For a supported Prisma 8 SQLite contract, invoke the project-local official
Prisma CLI through [[prisma8|the Prisma 8 command bridge]]:

```sh
prismax generate --config prisma.config.ts --generator sequelize --out generated
```

The generated `models.ts` registers models on your own Sequelize 6 instance.
It does not connect to your database or create/migrate tables on import.

```ts
import { Sequelize } from "sequelize";
import { defineModels } from "./generated/models.js";

const sequelize = new Sequelize({ dialect: "sqlite", storage: ":memory:" });
const { Item } = defineModels(sequelize);
```

Install Sequelize and its driver in the consuming project. They are not
runtime dependencies of Prismax. The verified versions are Sequelize
6.37.8 and sqlite3 6.0.1. The driver requires Node 20.17 or later; the
generator's Node minimum is unchanged.

Property names follow Prisma; mapped table and SQL column names are
preserved. The adapter sets `timestamps: false` and requires an explicit
primary key so Sequelize does not invent timestamp or ID columns.
It supports ordered single/compound IDs, single integer `autoincrement()`,
SQLite text/Boolean/integer/real/datetime/blob columns, nullability, simple
verified scalar defaults, and a real SQLite `CURRENT_TIMESTAMP` default for
`now()`. Other providers, relations, indexes, unique indexes, database
schemas, custom primary key names and unsupported types/defaults cause
diagnostics without partial output. Ignored models (`@@ignore`) and fields
(`@ignore`) are rejected rather than silently emitted or dropped. Because
SQLite compares identifiers case-insensitively, mapped table names that differ
only by case, and mapped column names within one model that differ only by
case, are rejected. Property names that shadow Sequelize model instance
members (for example `get`, `set`, `save`, `update`, `destroy`, `reload`,
`where`, `increment`, `decrement`, `equals` and `restore`) are rejected too.

The default test compiles and loads generated models with Sequelize and checks
metadata without loading a native driver. CI additionally downloads the
checksum-pinned official sqlite3 N-API v6 Linux x64 (glibc) release artifact
into the local test dependency; the script does not run package installers.
After the frozen dependency install, use the same fixture on Linux x64:

```sh
mise exec -- python3 scripts/provision_sequelize_sqlite.py
mise exec -- pnpm test:sequelize-sqlite
PRISMAX_SEQUELIZE_SQLITE_SMOKE=1 mise exec -- pnpm exec vitest run test/adapters/sequelize.test.ts
```

The official-path test covers CRUD with mapped autoincrement and compound keys,
including persistence after reopening a disposable file-backed database. The legacy
smoke uses only an in-memory database. Automatic native build scripts remain blocked
so ordinary installs do not download or build a driver.

Programmatic API: `prisma-x/adapters/sequelize`. See
[Sequelize v6 model basics](https://sequelize.org/docs/v6/core-concepts/model-basics/).
