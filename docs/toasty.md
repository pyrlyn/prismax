---
title: Toasty adapter
tags: [prismax, reference]
---

# Toasty adapter

`prismax generate --config prisma.config.ts --generator toasty --out src`
emits Rust models using [Tokio Toasty](https://github.com/tokio-rs/toasty)
for pre-existing SQLite tables. Include the generated modules in your crate
and register their models with Toasty. Table and Rust field names represent
mapped SQLite storage identifiers.

The initial subset keeps one assigned String, Int or BigInt primary key and
nullable scalar fields. Defaults including auto-increment, ignored models,
relations, secondary indexes, composite keys, and unsupported types are
rejected without partial output. This adapter does not apply DDL or migrations.
See [[prisma8|the Prisma 8 bridge]] for additional input limits.

The Cargo fixture locks Toasty 0.12.0 and runs against an
independently created SQLite table to verify native CRUD and reread.
