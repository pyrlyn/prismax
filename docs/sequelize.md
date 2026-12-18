# Sequelize adapter (SQLite)

```sh
prismax generate --adapter sequelize --schema schema.prisma --out generated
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
diagnostics without partial output.

The regular test compiles and loads the generated models with real Sequelize
and tests ORM metadata without loading a native driver. For a local native
SQLite smoke, provision the exact sqlite3 test binary from the official
release for your platform, verify its release digest, then run:

```sh
PRISMAX_SEQUELIZE_SQLITE_SMOKE=1 pnpm exec vitest run test/adapters/sequelize.test.ts
```

The smoke only creates a temporary in-memory database. Automatic native build
scripts are blocked so ordinary installs do not download or build a driver.

Programmatic API: `prisma-x/adapters/sequelize`. See
[Sequelize v6 model basics](https://sequelize.org/docs/v6/core-concepts/model-basics/).
