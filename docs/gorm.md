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

This writes `internal/db/models/models.go`, package `models`. The library entry point is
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
pnpm build
python3 scripts/check_gorm.py
```

The fixture runs the built CLI, compiles its output with Go 1.26.12 and a working C compiler
(cgo), then uses [GORM v1.31.2](https://github.com/go-gorm/gorm/releases/tag/v1.31.2) and
[the SQLite driver v1.6.0](https://github.com/go-gorm/sqlite/tree/v1.6.0). No external database
is used.
