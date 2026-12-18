---
title: MongoDB CLI fixture
tags: [prismax, testing, guide]
---

# MongoDB CLI fixture

[documents.prisma](../test/e2e-fixtures/mongodb/documents.prisma) is the MongoDB
companion to the comprehensive PostgreSQL fixture. It
contains two collections with ObjectId and caller-supplied String IDs, and
three embedded types. It exercises mapped names, deeply embedded fields,
BSON scalar types, required fields, defaults, empty strings, empty lists,
explicit null and missing values. Mongoose must not invent IDs for embedded
documents.

[references.prisma](../test/e2e-fixtures/mongodb/references.prisma) is
valid Prisma syntax but outside the Mongoose adapter's implemented subset.
It must exit with `UNSUPPORTED_RELATION` without writing a partial file.
Secondary, compound and unique indexes are not supported by this adapter;
the PostgreSQL fixture is not evidence of MongoDB index support.

```sh
mise exec -- pnpm build
mise exec -- node scripts/check-mongodb-cli-e2e.mjs
```

This exercises the built CLI, pinned Prisma WASM, generated Mongoose schemas
and Mongoose's BSON encoder.

This first check does not connect to MongoDB or prove server persistence.

## Live MongoDB runtime

The independent Vitest job installs the locally packed Prismax package into a
clean consumer and uses its installed executable (`PRISMAX_E2E_BIN`). The
test runs `prismax generate --config test/e2e-fixtures/mongodb/prisma.config.ts
--generator mongoose`. Prismax invokes the fixture project's official pinned
Prisma 8 CLI with `contract emit`, checks its returned artifact and lowers
the supported native MongoDB contract into Mongoose models. No Prisma 6/7
fallback, migration command, or precomputed contract participates. A separate
Prisma 8 fixture emits a supported-by-Prisma BSON Int64-as-number field and
proves Prismax refuses the contract without creating generated files.

The fixture uses separate ObjectId and String-keyed collections and verifies
create, read, update with reread and delete with an absence assertion against
an isolated, authenticated MongoDB. It checks stored mapped fields, numeric
BSON types and the emitted creation timestamp. The test removes only its own
randomly named database and checks that it is gone.

Use a disposable MongoDB fixture on loopback with admin credentials
`prismax_e2e` / `prismax_e2e`. The CI job provisions the pinned MongoDB 8.0.40
container. To reproduce with a separately started disposable service:

```sh
mise exec -- pnpm build
pack=$(mktemp -d)
app=$(mktemp -d)
mise exec -- pnpm pack --pack-destination "$pack"
mise exec -- npm install --prefix "$app" --ignore-scripts --no-audit --no-fund "$pack"/*.tgz
PRISMAX_E2E_BIN="$app/node_modules/.bin/prismax" PRISMAX_MONGODB_PORT=54473 \
  mise exec -- pnpm exec vitest run --config vitest.mongodb.config.ts
```

Unlike the legacy fixture above, the native Prisma 8 contract does not carry
literal/list/embedded defaults or nested field aliases. The runtime test
supplies the necessary values explicitly and uses physical embedded field
names. This tests generated Mongoose models, not Prisma ORM client CRUD or
database migrations.
