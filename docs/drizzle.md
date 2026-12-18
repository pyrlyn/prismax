---
title: Drizzle adapter
tags: [prismax, module]
---

# Drizzle adapter (PostgreSQL)

Generate an ESM TypeScript schema from a supported Prisma schema:

```sh
prismax generate --adapter drizzle --schema schema.prisma --out generated
```

The generated module, `generated/schema.ts`, imports `drizzle-orm/pg-core`.
Install Drizzle in your application; it is not a Prisma-X runtime dependency.
The adapter was tested with Drizzle 0.45.4. The library entry point is
`prisma-x/adapters/drizzle` and exports `drizzleAdapter`.

Exports are named `model_<PrismaModelName>`. Property names use Prisma
names, and SQL identifiers use the database names (including `@map`,
`@@map` and primary-key `map`). Supported constraints are not-null and
named single/composite primary keys. DDL is not applied to a database.

This first slice supports PostgreSQL scalar columns (except Bytes and lists),
selected native types, database literals for text/Boolean/integer/float
columns, integer `autoincrement()`, and default `DateTime @default(now())`.
The exact native type allowlist lives in the adapter. BigInt columns use
JavaScript `bigint`; Decimal defaults to PostgreSQL `numeric(65,30)` and
is represented as a string in Drizzle.

The adapter reports diagnostics and emits **no files** when it encounters
another provider, a database schema other than explicit `public`, enums, relations, secondary
or unique indexes, unrecognized column types/defaults, or Prisma-managed
`@updatedAt`. In particular, the shared Prisma IR does not retain the index
modifiers necessary to generate a semantically equivalent index. This is
not a migration, relation-generator, or full PostgreSQL parity tool.

See the official [Drizzle schema guide](https://orm.drizzle.team/docs/sql-schema-declaration).

## Prisma 8 end-to-end proof

```sh
mise exec -- pnpm build
PRISMAX_DRIZZLE_POSTGRES_PORT=5432 mise exec -- pnpm test:drizzle-postgres
```

Use a disposable PostgreSQL server on loopback (database, role and password:
`prismax_e2e`). The test invokes the built Prismax CLI's `--config` mode so
the pinned official Prisma 8 CLI emits the contract before Drizzle code is
generated. Vitest compiles that code and exercises insert, read, update,
independent reread, delete, and absence against an independently declared
`public.drizzle_users` table in a rolled-back transaction. It excludes
`public` from its search path to verify explicit namespace mapping. This
proves only the supported scalar PostgreSQL subset; the fixture does not
include unique indexes or relations.
