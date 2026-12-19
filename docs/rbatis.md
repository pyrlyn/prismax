---
title: RBatis adapter
tags: [prismax, reference]
---

# RBatis adapter

`prismax generate --config prisma.config.ts --generator rbatis --out src`
generates Rust structs with [RBatis](https://github.com/rbatis/rbatis) CRUD
methods for existing SQLite tables. Fields use physical mapped column names.
The initial slice uses lowercase ASCII storage identifiers, one assigned
scalar key and nullable scalar columns. Defaults (including auto-increment),
relations, compound keys, secondary indexes, Boolean and unsupported types are rejected
without partial output. This is not a migration tool. The
[[prisma8|contract bridge]] further limits supported inputs.

CI uses Rust tooling pinned in mise and validates live SQLite
CRUD, reread and absence with independent DDL and locked Cargo dependencies.
