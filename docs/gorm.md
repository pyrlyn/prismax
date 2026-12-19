---
title: GORM adapter
tags:
  - prismax
  - module
---

# GORM adapter

Generate typed Go models for an existing SQLite database. Prisma remains responsible for the
schema and migrations. The adapter does not generate GORM migrations or claim that
`AutoMigrate` reproduces a Prisma schema.

```sh
prismax generate --adapter gorm --schema prisma/schema.prisma --out internal/db
```

For a SQLite contract emitted by the official Prisma 8 CLI, use:

```sh
prismax generate --config prisma.config.ts --generator gorm --out internal/db
```

The Prisma 8 path is subject to the [[prisma8|contract bridge limitations]]:
currently integer (including BigInt), text, real, boolean and blob codecs are
covered; the legacy adapter's DateTime support is not a Prisma 8 coverage claim.

This writes `internal/db/models/models.go`, package `models`, with a generated-code warning.
The library entry point is
`gormAdapter` from `prisma-x/adapters/gorm`. See [[adapters]] for the shared contract.

- SQLite only. Mapped columns and tables use explicit names. Only simple ASCII identifiers
  are accepted for storage names.
- Supports required or nullable String, Boolean, Int, BigInt, Float, DateTime and Bytes.
  Nullable fields are pointers; Prisma Int and BigInt use Go int32 and int64 respectively.
- Requires one String, Int or BigInt primary key. Only a database autoincrement default
  on an integer primary key is emitted. GORM's implicit ID and timestamp behavior must
  not change the schema's behavior.
- Relations, arrays, enums, JSON, Decimal, composite keys, secondary indexes and unique
  constraints, other defaults, ignored entities, `@updatedAt`, native type overrides and
  database namespaces return errors with no partial output.

## Verification

```sh
mise exec -- pnpm build
mise exec -- python3 scripts/check_gorm.py
mise exec -- python3 scripts/check_gorm.py --prisma8
```

Both fixtures invoke the built CLI, compile its output with Go 1.26.12 from
[`mise.toml`](../mise.toml) and a C compiler (cgo), and exercise
[GORM v1.31.2](https://github.com/go-gorm/gorm/releases/tag/v1.31.2) through
[its SQLite driver v1.6.0](https://github.com/go-gorm/sqlite/tree/v1.6.0).
The Prisma 8 fixture emits an official contract, pre-creates independently defined
tables in a temporary SQLite file, and uses GORM to create, read, update, read back,
delete and confirm absence. A valid compound-key contract is rejected with no
files. Neither fixture needs an external database or uses `AutoMigrate`.
