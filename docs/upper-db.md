---
title: upper/db adapter
tags: [prismax, reference]
---

# upper/db adapter

`prismax generate --config prisma.config.ts --generator upper-db --out generated`
emits Go models with physical table names and `db` tags for [upper/db](https://github.com/upper/db).
The initial SQLite slice supports nullable scalars, mapped names, and one
primary key. It rejects relations, compound keys, secondary indexes and
defaults other than numeric identity, each with an `UPPER_DB_*` diagnostic and
no generated files. It does not connect or apply migrations.
The [[prisma8|contract bridge]] further limits supported types.

The pinned Go fixture exercises real upper/db SQLite CRUD against independent
DDL, including reread and absence. Go is pinned in mise; the test dependencies
are pinned in the checked-in Go module.

The unit suite in [test/adapters/upper-db.test.ts](../test/adapters/upper-db.test.ts)
snapshots the generated Go and covers every rejection path.
