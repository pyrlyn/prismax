---
title: RBatis adapter
tags: [prismax, module]
---

# RBatis adapter

Generate Rust structs with [RBatis](https://github.com/rbatis/rbatis) CRUD methods for
existing SQLite tables. Prisma remains responsible for the schema and migrations; this is
not a migration tool.

For a SQLite contract emitted by the official Prisma 8 CLI:

```sh
prismax generate --config prisma.config.ts --generator rbatis --out src
```

A legacy Prisma schema with a `sqlite` datasource also works:

```sh
prismax generate --adapter rbatis --schema prisma/schema.prisma --out src
```

The Prisma 8 path is subject to the [[prisma8|contract bridge limitations]].
See [[adapters]] for the shared contract.

## Output layout

One file per model, named after the model in lowercase: `model Widget` writes
`widget.rs`. Declare each file as a module of your crate (`mod widget;`). Each file starts
with a generated-code warning and holds:

```rust
#[derive(Clone, Debug, serde::Serialize, serde::Deserialize)]
pub struct Widget {
    pub widget_id: i64,
    pub display_name: String,
    pub note: Option<String>,
}
rbatis::crud!(Widget{},"app_widgets");
```

The struct name is the Prisma model name. Field names are the physical column names
(`@map` or the field name) and the `crud!` table name is the physical table name
(`@@map`). RBatis uses both as bare SQL identifiers, so nothing is renamed or quoted.

## Type mapping

| Prisma | Rust |
| --- | --- |
| `String` | `String` |
| `Int` | `i32` |
| `BigInt` | `i64` |
| `Float` | `f64` |

Nullable fields (`?`) become `Option<T>`. Every other scalar type, including `Boolean`,
`DateTime`, `Decimal`, `Json` and `Bytes`, is rejected.

## Library entry point

`rbatisAdapter` from `prisma-x/adapters/rbatis`.

## Diagnostics

All diagnostics are errors, and any error means no files are written.

| Code | Cause |
| --- | --- |
| `RBATIS_SCHEMA` | Provider other than SQLite, no models, relations, enums, composite types or database namespaces |
| `RBATIS_MODEL` | Table name that is not lowercase ASCII (`^[a-z][a-z0-9_]*$`), an SQLite keyword or `sqlite_*`; a duplicate table; ignored models; `@unique`/`@@unique`/`@@index`; a model name whose lowercase form is a Rust keyword or `lib`, `main` or `mod`; colliding generated filenames (`Item` and `ITEM`) |
| `RBATIS_PRIMARY_KEY` | Anything but exactly one required `String`, `Int` or `BigInt` `@id` (compound keys included) |
| `RBATIS_FIELD` | Defaults (including `autoincrement()`), `@updatedAt`, native type attributes, lists, ignored fields, unsupported types, and column names that are not lowercase ASCII or are Rust or SQLite keywords (`select`, `type`) |

Unmapped camelCase fields are rejected, not renamed: `createdBy Int` fails with
`RBATIS_FIELD`. Add `@map("created_by")` so the struct field matches the real column.

## Verification

```sh
mise exec -- pnpm build
mise exec -- python3 scripts/check_rbatis_sqlite.py
```

[`scripts/check_rbatis_sqlite.py`](../scripts/check_rbatis_sqlite.py) runs the built CLI on
the Prisma 8 fixture in [`test/fixtures/rbatis`](../test/fixtures/rbatis), checks that a
compound-key contract fails with `RBATIS_PRIMARY_KEY` and writes no files, then runs
`cargo test --locked` with Rust from [`mise.toml`](../mise.toml) and RBatis 4.9.11 with
`rbdc-sqlite` 4.9.8. The test creates the table with independent DDL and exercises insert,
read, update, reread, delete and absence. CI runs it as the "Run generated RBatis models
against SQLite" step. Unit tests and file snapshots are in
[`test/adapters/rbatis.test.ts`](../test/adapters/rbatis.test.ts).

## Limitations

- SQLite only, existing tables only. No DDL, migrations or relation helpers.
- No defaults: generated structs always carry every column, so a database default or
  auto-increment key would be overwritten by RBatis inserts.
- No `Boolean` or date and time types in this slice.
