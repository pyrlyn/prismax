---
title: SeaORM 2 adapter
tags: [prismax, guide]
---

# SeaORM 2 adapter

Generate Rust entities for an **existing SQLite schema**, not a migration:

```sh
prismax generate --adapter seaorm --schema schema.prisma --out src
```

Add `mod entities;` in your crate. SeaORM 2.0.4 is the pinned release in the
integration fixture (Rust 1.94 minimum); enable its `macros` feature and the
features appropriate for your SQLite runtime. Each model has its own module
under `src/entities/`, with SeaORM's `Entity`, `Model`, and `ActiveModel`.

The initial mapping is SQLite only: `String → String` (TEXT), `Boolean → bool`,
`Int → i32`, `BigInt → i64`, `Float → f64`, `Bytes → Vec<u8>`. Optional values
use `Option<T>`. `@map` and `@@map` determine the exact SQL names. Keys must be
required Int, BigInt, or String fields. Composite keys keep Prisma's key order,
and the only generated key behavior is `autoincrement()` for a single Int
primary key. Other primary keys are supplied by the caller.

Generation diagnoses unsupported scalar types (including DateTime, Decimal and
Json), enum columns, native annotations, lists, and unmapped keys rather than
writing an incomplete entity. Ignored models are not emitted. Relation helpers
and implicit join tables are not generated; scalar foreign-key columns remain.
Declared indexes and unique constraints, server/client defaults apart from that
one key case, and `@updatedAt` behavior are not recreated. Use tables created by
your existing tool and set values as required by that schema.

Run the locked CLI → Rust → SQLite fixture with:

```sh
mise exec -- pnpm build
mise exec -- python3 scripts/check_seaorm_models.py
```

The GitHub Actions CI workflow runs the same fixture after building the CLI and
uses the Rust, Python, and Node versions pinned in `mise.toml`.
