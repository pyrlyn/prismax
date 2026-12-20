---
title: Toasty adapter
tags: [prismax, module]
---

# Toasty adapter

Generate Rust models using [Tokio Toasty](https://github.com/tokio-rs/toasty) for existing
SQLite tables. Prisma remains responsible for the schema and migrations; this adapter does
not apply DDL or migrations.

For a SQLite contract emitted by the official Prisma 8 CLI:

```sh
prismax generate --config prisma.config.ts --generator toasty --out src
```

A legacy Prisma schema with a `sqlite` datasource also works:

```sh
prismax generate --adapter toasty --schema prisma/schema.prisma --out src
```

The Prisma 8 path is subject to the [[prisma8|contract bridge limitations]].
See [[adapters]] for the shared contract.

## Output layout

One file per model, named after the model in lowercase: `model Widget` writes
`widget.rs`. Declare each file as a module of your crate (`mod widget;`) and register the
models with Toasty (`toasty::models!(Widget)`). Each file starts with a generated-code
warning and holds:

```rust
#[derive(Debug, toasty::Model)]
#[table = "app_widgets"]
pub struct Widget {
    #[key]
    pub widget_id: i64,
    pub display_name: String,
    pub note: Option<String>,
}
```

The struct name is the Prisma model name. `#[table = "…"]` is the physical table name
(`@@map`), field names are the physical column names (`@map` or the field name), and the
primary key field carries `#[key]`. Nothing is renamed.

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

`toastyAdapter` from `prisma-x/adapters/toasty`.

## Diagnostics

All diagnostics are errors, and any error means no files are written.

| Code | Cause |
| --- | --- |
| `TOASTY_SCHEMA` | Provider other than SQLite, no models, relations, enums, composite types or database namespaces |
| `TOASTY_MODEL` | Table name that is not lowercase ASCII (`^[a-z][a-z0-9_]*$`), an SQLite keyword or `sqlite_*`; a duplicate table; ignored models; `@unique`/`@@unique`/`@@index`; a model name whose lowercase form is a Rust keyword or `lib`, `main` or `mod`; colliding generated filenames (`Item` and `ITEM`) |
| `TOASTY_PRIMARY_KEY` | Anything but exactly one required `String`, `Int` or `BigInt` `@id` (compound keys included) |
| `TOASTY_FIELD` | Defaults (including `autoincrement()`), `@updatedAt`, native type attributes, lists, ignored fields, unsupported types, and column names that are not lowercase ASCII or are Rust or SQLite keywords (`select`, `type`) |

Unmapped camelCase fields are rejected, not renamed: `createdBy Int` fails with
`TOASTY_FIELD`. Add `@map("created_by")` so the struct field matches the real column.

## Verification

```sh
mise exec -- pnpm build
mise exec -- python3 scripts/check_toasty_sqlite.py
```

[`scripts/check_toasty_sqlite.py`](../scripts/check_toasty_sqlite.py) runs the built CLI on
the Prisma 8 fixture in [`test/fixtures/toasty`](../test/fixtures/toasty), checks that a
compound-key contract fails with `TOASTY_PRIMARY_KEY` and writes no files, then runs
`cargo test --locked` with Rust from [`mise.toml`](../mise.toml) and Toasty 0.12.0. The
test creates the table with independent DDL through `rusqlite` and exercises create, read,
update, reread, delete and absence. CI runs it as the "Run generated Toasty models against
SQLite" step. Unit tests and file snapshots are in
[`test/adapters/toasty.test.ts`](../test/adapters/toasty.test.ts).

## Limitations

- SQLite only, existing tables only. No DDL, migrations or relation helpers.
- No defaults, including auto-increment keys: every key is assigned by the application.
- No `Boolean` or date and time types in this slice.
